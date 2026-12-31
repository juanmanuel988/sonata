import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './auth';
import {
  getPacificDateKey,
  isCreatorEmail,
  setSharedQuotaReporter,
  updateSharedQuotaState,
} from './quotaTracker';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

interface PendingBatch {
  pacificDate: string;
  points: number;
  requests: number;
  exhausted: boolean;
}

let activeUid: string | null = null;
let pendingBatch: PendingBatch | null = null;
let flushTimer: number | null = null;
let unsubscribeCreatorListener: (() => void) | null = null;
let knownExhaustedDate: string | null = null;

async function flushPendingQuota(): Promise<void> {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }

  const batch = pendingBatch;
  const uid = activeUid || auth.currentUser?.uid || null;
  if (!batch || !uid || !auth.currentUser?.emailVerified) {
    return;
  }
  if (batch.points <= 0 && !batch.exhausted) {
    pendingBatch = null;
    return;
  }

  // Respect Firestore rules batch safety cap (<= 2500 pts, <= 50 requests per write)
  const chunkPoints = Math.min(2500, Math.max(0, Math.round(batch.points)));
  const chunkRequests = Math.min(50, Math.max(0, Math.round(batch.requests)));
  const remainingPoints = batch.points - chunkPoints;
  const remainingRequests = batch.requests - chunkRequests;

  if (remainingPoints > 0 || remainingRequests > 0) {
    pendingBatch = {
      pacificDate: batch.pacificDate,
      points: remainingPoints,
      requests: remainingRequests,
      exhausted: batch.exhausted,
    };
  } else {
    pendingBatch = null;
  }

  if (batch.exhausted) {
    knownExhaustedDate = batch.pacificDate;
  }
  const exhaustedFlag =
    batch.exhausted || knownExhaustedDate === batch.pacificDate;

  const docPath = `quota_daily/${batch.pacificDate}/users/${uid}`;
  try {
    await setDoc(
      doc(db, 'quota_daily', batch.pacificDate, 'users', uid),
      {
        userId: uid,
        pacificDate: batch.pacificDate,
        usedPoints: increment(chunkPoints),
        requestsCount: increment(chunkRequests),
        exhausted: exhaustedFlag,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    } catch {
      // Do not break music playback if Firestore quota/network fails transiently
    }
  }

  if (pendingBatch) {
    await flushPendingQuota();
  }
}

function scheduleQuotaReport(
  pacificDate: string,
  cost: number,
  exhausted = false
): void {
  if (!activeUid && !auth.currentUser?.uid) return;

  if (pendingBatch && pendingBatch.pacificDate !== pacificDate) {
    void flushPendingQuota();
  }

  if (!pendingBatch) {
    pendingBatch = {
      pacificDate,
      points: cost,
      requests: cost > 0 ? 1 : 0,
      exhausted,
    };
  } else {
    pendingBatch.points += cost;
    if (cost > 0) pendingBatch.requests += 1;
    if (exhausted) pendingBatch.exhausted = true;
  }

  if (exhausted) {
    void flushPendingQuota();
    return;
  }

  if (flushTimer === null) {
    flushTimer = window.setTimeout(() => {
      void flushPendingQuota();
    }, 1800);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    void flushPendingQuota();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushPendingQuota();
    }
  });
}

export function startQuotaSync(user: User | null): void {
  if (!user || !user.emailVerified) {
    stopQuotaSync();
    return;
  }

  activeUid = user.uid;
  setSharedQuotaReporter(scheduleQuotaReport);
  void testFirestoreConnection();

  if (unsubscribeCreatorListener) {
    unsubscribeCreatorListener();
    unsubscribeCreatorListener = null;
  }

  if (!isCreatorEmail(user.email)) {
    updateSharedQuotaState(null);
    return;
  }

  const today = getPacificDateKey();
  const collectionPath = `quota_daily/${today}/users`;
  const usersQuery = query(
    collection(db, 'quota_daily', today, 'users'),
    where('pacificDate', '==', today)
  );

  unsubscribeCreatorListener = onSnapshot(
    usersQuery,
    (snapshot) => {
      let totalPoints = 0;
      let totalRequests = 0;
      let anyExhausted = false;

      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<{
          usedPoints: number;
          requestsCount: number;
          exhausted: boolean;
        }>;
        totalPoints += Math.max(0, Number(data.usedPoints) || 0);
        totalRequests += Math.max(0, Number(data.requestsCount) || 0);
        if (data.exhausted) anyExhausted = true;
      });

      updateSharedQuotaState({
        pacificDate: today,
        usedPoints: totalPoints,
        requestsCount: totalRequests,
        exhausted: anyExhausted,
        activeUsersToday: snapshot.size,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch {
        // Keep creator UI falling back gracefully to local snapshot if Firestore is unreachable
      }
    }
  );
}

export function stopQuotaSync(): void {
  void flushPendingQuota();
  activeUid = null;
  setSharedQuotaReporter(null);
  if (unsubscribeCreatorListener) {
    unsubscribeCreatorListener();
    unsubscribeCreatorListener = null;
  }
  updateSharedQuotaState(null);
}
