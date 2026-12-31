import React, { useEffect, useState } from 'react';
import { Link2, X } from 'lucide-react';

interface ImportPlaylistModalProps {
  open: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: (urlOrId: string) => void;
  onClose: () => void;
}

export const ImportPlaylistModal: React.FC<ImportPlaylistModalProps> = ({
  open,
  isLoading,
  errorMessage,
  onSubmit,
  onClose,
}) => {
  const [value, setValue] = useState('');

  useEffect(() => {
    if (open) setValue('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isLoading, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || isLoading) return;
    onSubmit(value.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-playlist-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#111115] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Link2 className="h-4 w-4 text-[#FF3B4E]" />
            <h2
              id="import-playlist-title"
              className="text-base font-semibold text-white"
            >
              Abrir playlist por enlace o ID
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-[#9898A6] hover:bg-white/6 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-[#9898A6] leading-relaxed">
            Si guardaste una lista de otro creador en YouTube Music o tienes el
            enlace directo, pégala aquí para escucharla o guardarla como copia
            editable en tu cuenta.
          </p>

          <div>
            <label
              htmlFor="import-playlist-input"
              className="block text-xs font-medium text-[#9898A6] mb-2"
            >
              Enlace de YouTube / YouTube Music o ID de la lista
            </label>
            <input
              id="import-playlist-input"
              type="text"
              required
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="https://music.youtube.com/playlist?list=PL..."
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-[#5F5F6E] focus:outline-none focus:border-[#FF3B4E]"
            />
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300">
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 text-sm font-medium rounded-xl text-[#B3B3BE] hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!value.trim() || isLoading}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isLoading ? 'Buscando…' : 'Cargar playlist'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
