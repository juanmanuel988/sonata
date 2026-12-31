import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './auth';
import { OperationType } from './quotaSync';
import { isCreatorEmail } from './quotaTracker';

export interface UserDirectoryEntry {
  userId: string;
  userNumber: number;
  displayLabel: string;
  specialNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const DEFAULT_UNIQUE_NOTES = [
  'Frecuencia #1 · Primer pulso de la comunidad Sonata. Tu ritmo abrió la sala.',
  'Frecuencia #2 · Armonía nocturna única. Cada playlist tuya deja huella.',
  'Frecuencia #3 · Acorde dorado. Gracias por ser de los primeros en explorar Sonata.',
  'Frecuencia #4 · Compás propio. Tu biblioteca tiene identidad irrepetible.',
  'Frecuencia #5 · Eco plateado. Donde otros solo escuchan, tú creas atmósfera.',
  'Frecuencia #6 · Sintonía pura. Guardián temprano del sonido en Sonata.',
  'Frecuencia #7 · Séptima nota del disco. Tu espacio musical tiene sello único.',
  'Frecuencia #8 · Octava resonante. Que nunca falte buena música en tus auriculares.',
];

export function getDefaultUniqueNoteForNumber(userNumber: number): string {
  if (userNumber === 0) {
    return 'Creador original de Sonata (#0) · Disco maestro con acceso completo al registro de usuarios y notas.';
  }
  const preset =
    DEFAULT_UNIQUE_NOTES[(userNumber - 1) % DEFAULT_UNIQUE_NOTES.length];
  return `${preset} (Registro único #${userNumber}).`;
}

function handleDirectoryError(
  error: unknown,
  operationType: OperationType,
  path: string
): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
  };
  console.error('Firestore Directory Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  return Date.now();
}

function sanitizeDisplayLabel(user: User): string {
  const raw =
    user.displayName?.trim() ||
    user.email?.split('@')[0]?.trim() ||
    'Oyente de Sonata';
  return raw.slice(0, 80) || 'Oyente de Sonata';
}

function mapDocToEntry(
  id: string,
  data: Record<string, unknown>
): UserDirectoryEntry {
  return {
    userId: typeof data.userId === 'string' ? data.userId : id,
    userNumber: Number(data.userNumber ?? 0),
    displayLabel:
      typeof data.displayLabel === 'string'
        ? data.displayLabel
        : 'Oyente de Sonata',
    specialNote: typeof data.specialNote === 'string' ? data.specialNote : '',
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

export async function ensureUserDirectoryRegistration(
  user: User
): Promise<UserDirectoryEntry | null> {
  if (!user.emailVerified) return null;

  const userPath = `user_directory/${user.uid}`;
  const userDocRef = doc(db, 'user_directory', user.uid);
  const counterDocRef = doc(db, 'registry_meta', 'users');
  const creator = isCreatorEmail(user.email);
  const displayLabel = sanitizeDisplayLabel(user);

  try {
    const existingSnap = await getDoc(userDocRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const mapped = mapDocToEntry(existingSnap.id, existingData);
      if (mapped.displayLabel !== displayLabel && displayLabel) {
        try {
          await updateDoc(userDocRef, {
            displayLabel,
            updatedAt: serverTimestamp(),
          });
          mapped.displayLabel = displayLabel;
        } catch {
          // Non-fatal if label update is skipped offline
        }
      }
      return mapped;
    }

    const created = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userDocRef);
      if (userSnap.exists()) {
        return mapDocToEntry(
          userSnap.id,
          userSnap.data() as Record<string, unknown>
        );
      }

      const counterSnap = await tx.get(counterDocRef);

      if (creator) {
        if (!counterSnap.exists()) {
          tx.set(counterDocRef, {
            nextNumber: 1,
            updatedAt: serverTimestamp(),
          });
        }
        tx.set(userDocRef, {
          userId: user.uid,
          userNumber: 0,
          displayLabel,
          specialNote: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          userId: user.uid,
          userNumber: 0,
          displayLabel,
          specialNote: '',
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
      }

      const assignedNumber = counterSnap.exists()
        ? Math.max(1, Number(counterSnap.data()?.nextNumber) || 1)
        : 1;

      if (counterSnap.exists()) {
        tx.update(counterDocRef, {
          nextNumber: assignedNumber + 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterDocRef, {
          nextNumber: assignedNumber + 1,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(userDocRef, {
        userId: user.uid,
        userNumber: assignedNumber,
        displayLabel,
        specialNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        userId: user.uid,
        userNumber: assignedNumber,
        displayLabel,
        specialNote: '',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
    });

    return created;
  } catch (error) {
    handleDirectoryError(error, OperationType.WRITE, userPath);
  }
}

export async function listAllUserDirectoryEntries(
  creatorUser: User
): Promise<UserDirectoryEntry[]> {
  if (!creatorUser.emailVerified || !isCreatorEmail(creatorUser.email)) {
    return [];
  }

  const path = 'user_directory';
  try {
    const q = query(
      collection(db, 'user_directory'),
      where('userNumber', '>=', 0),
      orderBy('userNumber', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapDocToEntry(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleDirectoryError(error, OperationType.LIST, path);
  }
}

export async function updateUserSpecialNote(
  creatorUser: User,
  targetUserId: string,
  nextNote: string
): Promise<string> {
  if (!creatorUser.emailVerified || !isCreatorEmail(creatorUser.email)) {
    throw new Error('Solo el creador puede editar las notas especiales.');
  }

  const sanitized = nextNote.trim().slice(0, 1000);
  const path = `user_directory/${targetUserId}`;
  try {
    await updateDoc(doc(db, 'user_directory', targetUserId), {
      specialNote: sanitized,
      updatedAt: serverTimestamp(),
    });
    return sanitized;
  } catch (error) {
    handleDirectoryError(error, OperationType.UPDATE, path);
  }
}
