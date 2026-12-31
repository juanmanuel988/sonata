import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Edit3, RefreshCw, Search, X } from 'lucide-react';
import {
  ensureUserDirectoryRegistration,
  getDefaultUniqueNoteForNumber,
  listAllUserDirectoryEntries,
  updateUserSpecialNote,
  UserDirectoryEntry,
} from '../lib/userRegistry';

interface SilverGoldDiscIconProps {
  className?: string;
}

export const SilverGoldDiscIcon: React.FC<SilverGoldDiscIconProps> = ({
  className = 'h-6 w-6',
}) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`silver-vinyl-${uid}`}
          x1="8"
          y1="6"
          x2="56"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#F4F5F7" />
          <stop offset="28%" stopColor="#A1A7B3" />
          <stop offset="52%" stopColor="#ECEEF2" />
          <stop offset="78%" stopColor="#7C8391" />
          <stop offset="100%" stopColor="#D7DBE2" />
        </linearGradient>
        <radialGradient
          id={`gold-center-${uid}`}
          cx="50%"
          cy="45%"
          r="55%"
        >
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </radialGradient>
      </defs>

      {/* Outer silver vinyl disc */}
      <circle
        cx="32"
        cy="32"
        r="29"
        fill={`url(#silver-vinyl-${uid})`}
        stroke="#E5E7EB"
        strokeOpacity="0.65"
        strokeWidth="1.2"
      />
      {/* Subtle vinyl grooves */}
      <circle
        cx="32"
        cy="32"
        r="24.5"
        stroke="#18181B"
        strokeOpacity="0.28"
        strokeWidth="0.9"
      />
      <circle
        cx="32"
        cy="32"
        r="20"
        stroke="#18181B"
        strokeOpacity="0.24"
        strokeWidth="0.8"
      />
      <circle
        cx="32"
        cy="32"
        r="15.5"
        stroke="#18181B"
        strokeOpacity="0.22"
        strokeWidth="0.8"
      />

      {/* Specular highlight arcs matching vinyl sheen */}
      <path
        d="M15 17C19.5 12.2 25.5 9.5 32 9.5"
        stroke="#FFFFFF"
        strokeOpacity="0.7"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M49 47C44.5 51.8 38.5 54.5 32 54.5"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Golden center label */}
      <circle
        cx="32"
        cy="32"
        r="11.2"
        fill={`url(#gold-center-${uid})`}
        stroke="#FEF3C7"
        strokeOpacity="0.8"
        strokeWidth="0.9"
      />
      {/* Inner gold ring */}
      <circle
        cx="32"
        cy="32"
        r="7.4"
        stroke="#78350F"
        strokeOpacity="0.35"
        strokeWidth="0.7"
      />
      {/* Spindle center hole */}
      <circle
        cx="32"
        cy="32"
        r="3"
        fill="#09090B"
        stroke="#FDE68A"
        strokeOpacity="0.55"
        strokeWidth="0.8"
      />
    </svg>
  );
};

interface SecretUserDiscModalProps {
  open: boolean;
  user: User | null;
  isCreator: boolean;
  initialEntry: UserDirectoryEntry | null;
  onEntryUpdated: (entry: UserDirectoryEntry) => void;
  onClose: () => void;
}

export const SecretUserDiscModal: React.FC<SecretUserDiscModalProps> = ({
  open,
  user,
  isCreator,
  initialEntry,
  onEntryUpdated,
  onClose,
}) => {
  const [myEntry, setMyEntry] = useState<UserDirectoryEntry | null>(initialEntry);
  const [allUsers, setAllUsers] = useState<UserDirectoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Creator note editor state
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  const loadData = async () => {
    if (!user || !user.emailVerified) {
      setMyEntry(null);
      setAllUsers([]);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const ensured = await ensureUserDirectoryRegistration(user);
      if (ensured) {
        setMyEntry(ensured);
        onEntryUpdated(ensured);
      }
      if (isCreator) {
        const list = await listAllUserDirectoryEntries(user);
        setAllUsers(list);
      }
    } catch {
      setErrorMsg(
        'No se pudo consultar el registro del disco. Verifica tu conexión e inténtalo de nuevo.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setMyEntry(initialEntry);
  }, [initialEntry]);

  useEffect(() => {
    if (!open) return;
    void loadData();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, user?.uid, isCreator]);

  if (!open) return null;

  const filteredUsers = allUsers.filter((entry) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      `#${entry.userNumber}`.includes(q) ||
      String(entry.userNumber) === q ||
      entry.displayLabel.toLowerCase().includes(q) ||
      entry.specialNote.toLowerCase().includes(q)
    );
  });

  const handleSaveNote = async (target: UserDirectoryEntry) => {
    if (!user || !isCreator) return;
    setIsSavingNote(true);
    setErrorMsg(null);
    try {
      const savedText = await updateUserSpecialNote(
        user,
        target.userId,
        draftNote
      );
      setAllUsers((prev) =>
        prev.map((u) =>
          u.userId === target.userId
            ? { ...u, specialNote: savedText, updatedAtMs: Date.now() }
            : u
        )
      );
      if (myEntry && myEntry.userId === target.userId) {
        const updatedSelf = {
          ...myEntry,
          specialNote: savedText,
          updatedAtMs: Date.now(),
        };
        setMyEntry(updatedSelf);
        onEntryUpdated(updatedSelf);
      }
      setEditingUid(null);
      setDraftNote('');
    } catch {
      setErrorMsg('No se pudo guardar la nota especial.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const activeNoteText = myEntry
    ? myEntry.specialNote.trim() ||
      getDefaultUniqueNoteForNumber(myEntry.userNumber)
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Disco especial de usuario Sonata"
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] rounded-2xl border border-amber-200/20 bg-[#101014] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-white/[0.04] border border-amber-300/25 flex items-center justify-center shrink-0">
              <SilverGoldDiscIcon className="h-8 w-8" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white tracking-tight">
                Edición Plateada · Centro Dorado
              </h2>
              <p className="text-xs text-[#9898A6] truncate">
                {myEntry
                  ? `Identificador de registro · Usuario #${myEntry.userNumber}`
                  : 'Registro único de oyentes en Sonata'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-lg text-[#8E8E9B] hover:bg-white/8 hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {!user || !user.emailVerified ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#14141A] p-5 text-center space-y-2.5">
              <SilverGoldDiscIcon className="h-14 w-14 mx-auto" />
              <h3 className="text-sm font-semibold text-white">
                Modo sin conexión (Sin número asignado)
              </h3>
              <p className="text-xs text-[#9898A6] max-w-md mx-auto leading-relaxed">
                Inicia sesión con tu cuenta de Google para recibir tu número
                permanente de usuario en Sonata y descubrir tu nota especial
                única.
              </p>
            </div>
          ) : isLoading && !myEntry ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-[#9898A6]">
              <SilverGoldDiscIcon className="h-12 w-12 animate-spin" />
              <span>Consultando tu número y nota especial…</span>
            </div>
          ) : myEntry ? (
            <div className="rounded-2xl border border-amber-300/25 bg-gradient-to-br from-[#181820] via-[#121217] to-[#111115] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <SilverGoldDiscIcon className="h-14 w-14 shrink-0" />
                  <div>
                    <p className="text-xs text-amber-300/90 font-medium">
                      {myEntry.userNumber === 0
                        ? 'Creador · Número maestro'
                        : 'Tu registro único en Sonata'}
                    </p>
                    <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums tracking-tight">
                      Usuario #{myEntry.userNumber}
                    </p>
                    <p className="text-xs text-[#9898A6]">
                      {myEntry.displayLabel}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08] space-y-1.5">
                <p className="text-xs font-semibold text-[#D4D4DC]">
                  Nota especial única
                </p>
                <p className="text-sm text-white leading-relaxed whitespace-pre-wrap">
                  {activeNoteText}
                </p>
              </div>
            </div>
          ) : null}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Creator-Only Directory & Note Editor */}
          {isCreator && user?.emailVerified && (
            <section className="pt-4 border-t border-white/[0.08] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Lista de usuarios por número ({allUsers.length})
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Solo tú como Usuario #0 puedes ver todos los usuarios y editar
                    sus notas especiales únicas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-xs font-medium text-white transition-colors disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  />
                  <span>Actualizar</span>
                </button>
              </div>

              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#737380] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por #número, nombre o texto de nota…"
                  className="w-full rounded-xl bg-[#09090B] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-amber-300/40"
                />
              </div>

              {filteredUsers.length === 0 ? (
                <p className="text-xs text-[#8E8E9B] py-4 text-center">
                  {isLoading
                    ? 'Cargando lista de usuarios…'
                    : 'No hay usuarios que coincidan con la búsqueda.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredUsers.map((entry) => {
                    const isEditing = editingUid === entry.userId;
                    const displayNote =
                      entry.specialNote.trim() ||
                      getDefaultUniqueNoteForNumber(entry.userNumber);

                    return (
                      <div
                        key={entry.userId}
                        className="rounded-xl border border-white/[0.08] bg-[#14141A] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-amber-300 tabular-nums">
                                #{entry.userNumber}
                              </span>
                              <span className="font-semibold text-white truncate">
                                {entry.displayLabel}
                              </span>
                              {entry.userNumber === 0 && (
                                <span className="text-[11px] text-[#9898A6]">
                                  · Creador
                                </span>
                              )}
                            </div>
                            {!isEditing && (
                              <p className="text-xs text-[#C8C8D4] leading-relaxed whitespace-pre-wrap">
                                {displayNote}
                              </p>
                            )}
                          </div>

                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUid(entry.userId);
                                setDraftNote(entry.specialNote);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[11px] font-medium text-[#D4D4DC] hover:text-white transition-colors shrink-0"
                            >
                              <Edit3 className="h-3 w-3" />
                              <span>Editar nota</span>
                            </button>
                          )}
                        </div>

                        {isEditing && (
                          <div className="space-y-2 pt-1">
                            <textarea
                              rows={3}
                              maxLength={1000}
                              value={draftNote}
                              onChange={(e) => setDraftNote(e.target.value)}
                              placeholder={`Escribe una nota especial única para el Usuario #${entry.userNumber} (déjala vacía para usar la predeterminada)...`}
                              className="w-full rounded-lg bg-[#09090B] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-amber-300/50"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#7E7E8B] tabular-nums">
                                {draftNote.length} / 1000
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingUid(null);
                                    setDraftNote('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-white/10 text-xs text-[#B3B3BE] hover:text-white"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingNote}
                                  onClick={() => void handleSaveNote(entry)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#09090B] text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>
                                    {isSavingNote ? 'Guardando…' : 'Guardar nota'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
