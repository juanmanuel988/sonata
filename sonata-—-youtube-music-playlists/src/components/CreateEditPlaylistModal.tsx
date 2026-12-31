import React, { useEffect, useState } from 'react';
import { Globe, Link2, Lock, X } from 'lucide-react';
import { PrivacyStatus, YouTubePlaylist } from '../lib/youtube';

interface CreateEditPlaylistModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialPlaylist?: YouTubePlaylist | null;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onSubmit: (values: {
    title: string;
    description: string;
    privacyStatus: PrivacyStatus;
  }) => void;
  onClose: () => void;
}

const PRIVACY_OPTIONS: Array<{
  value: PrivacyStatus;
  label: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  {
    value: 'private',
    label: 'Privada',
    hint: 'Solo tú puedes verla y escucharla.',
    icon: <Lock className="h-4 w-4" />,
  },
  {
    value: 'unlisted',
    label: 'No listada',
    hint: 'Cualquier persona con el enlace puede verla.',
    icon: <Link2 className="h-4 w-4" />,
  },
  {
    value: 'public',
    label: 'Pública',
    hint: 'Visible en tu canal y en búsquedas.',
    icon: <Globe className="h-4 w-4" />,
  },
];

export const CreateEditPlaylistModal: React.FC<CreateEditPlaylistModalProps> = ({
  open,
  mode,
  initialPlaylist,
  isSubmitting,
  errorMessage,
  onSubmit,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [privacyStatus, setPrivacyStatus] = useState<PrivacyStatus>('private');

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && initialPlaylist) {
        setTitle(initialPlaylist.title);
        setDescription(initialPlaylist.description || '');
        setPrivacyStatus(initialPlaylist.privacyStatus || 'private');
      } else {
        setTitle('');
        setDescription('');
        setPrivacyStatus('private');
      }
    }
  }, [open, mode, initialPlaylist]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isSubmitting) return;
    onSubmit({
      title: title.trim(),
      description: description.trim(),
      privacyStatus,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111115] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.08]">
          <h2
            id="playlist-modal-title"
            className="text-lg font-semibold text-[#F4F4F6]"
          >
            {mode === 'create'
              ? 'Nueva playlist en YouTube'
              : 'Editar playlist'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-[#9898A6] hover:bg-white/6 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label
              htmlFor="playlist-title-input"
              className="block text-xs font-medium text-[#9898A6] mb-2"
            >
              Nombre de la playlist
            </label>
            <input
              id="playlist-title-input"
              type="text"
              required
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Sesiones nocturnas, Entrenamiento, Favoritas 2026"
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#5F5F6E] focus:outline-none focus:border-[#FF3B4E]"
            />
          </div>

          <div>
            <label
              htmlFor="playlist-desc-input"
              className="block text-xs font-medium text-[#9898A6] mb-2"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="playlist-desc-input"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notas sobre el estilo musical o estado de ánimo de esta lista"
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#5F5F6E] focus:outline-none focus:border-[#FF3B4E] resize-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#9898A6] mb-2">
              Privacidad
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PRIVACY_OPTIONS.map((option) => {
                const active = privacyStatus === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setPrivacyStatus(option.value)}
                    className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'bg-[#FF3B4E]/10 border-[#FF3B4E]/60 text-white'
                        : 'bg-[#09090B] border-white/[0.08] text-[#9898A6] hover:border-white/20 hover:text-[#F4F4F6]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {option.icon}
                      <span>{option.label}</span>
                    </div>
                    <span className="text-[11px] leading-snug text-[#848491]">
                      {option.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300">
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium rounded-xl text-[#B3B3BE] hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!title.trim() || isSubmitting}
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isSubmitting
                ? 'Guardando…'
                : mode === 'create'
                ? 'Crear playlist'
                : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
