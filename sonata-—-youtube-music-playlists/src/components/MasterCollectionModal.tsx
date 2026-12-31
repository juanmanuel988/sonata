import React, { useEffect } from 'react';
import { Layers, PlusCircle, RefreshCw, Trash2, X } from 'lucide-react';

interface MasterCollectionModalProps {
  open: boolean;
  existingCount: number;
  playlistCount: number;
  isUpdating: boolean;
  progressText?: string | null;
  onConfirm: (mode: 'merge' | 'replace') => void;
  onCancel: () => void;
}

export const MasterCollectionModal: React.FC<MasterCollectionModalProps> = ({
  open,
  existingCount,
  playlistCount,
  isUpdating,
  progressText,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open || isUpdating) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isUpdating, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => !isUpdating && onCancel()}
      role="dialog"
      aria-modal="true"
      aria-label="Actualizar Colección maestra"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#111116] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#FF3B4E]/15 border border-[#FF3B4E]/35 flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4 text-[#FF5263]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white">
                {existingCount > 0
                  ? 'Actualizar Colección maestra'
                  : 'Crear Colección maestra'}
              </h2>
              <p className="text-[11px] text-[#8E8E9B] truncate">
                {playlistCount}{' '}
                {playlistCount === 1 ? 'playlist' : 'playlists'} + Tus Me Gusta (Flexible)
              </p>
            </div>
          </div>
          {!isUpdating && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cerrar"
              className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white hover:bg-white/8"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          {isUpdating ? (
            <div className="py-6 text-center space-y-3">
              <RefreshCw className="h-7 w-7 text-[#FF5263] mx-auto animate-spin" />
              <p className="text-sm font-semibold text-white">
                Escaneando tu biblioteca…
              </p>
              <p className="text-xs text-[#9898A6]">
                {progressText || 'Preparando listas y Tus Me Gusta (Flexible)…'}
              </p>
            </div>
          ) : existingCount > 0 ? (
            <>
              <p className="text-xs text-[#C4C4D0] leading-relaxed">
                Actualmente tienes{' '}
                <strong className="text-white tabular-nums">
                  {existingCount}
                </strong>{' '}
                {existingCount === 1 ? 'canción guardada' : 'canciones guardadas'}{' '}
                en local. Antes de reconectar y actualizar desde YouTube, elige
                qué hacer con las anteriores:
              </p>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onConfirm('merge')}
                  className="w-full p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/16 text-left transition-colors flex items-start gap-3"
                >
                  <PlusCircle className="h-4.5 w-4.5 text-emerald-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">
                      Solo agregar las nuevas
                    </p>
                    <p className="text-[11px] text-[#B8C4BC] mt-0.5 leading-snug">
                      Conserva todas las canciones que ya estaban guardadas y
                      solo añade las nuevas que no existían (sin duplicados).
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onConfirm('replace')}
                  className="w-full p-3.5 rounded-xl border border-[#FF3B4E]/35 bg-[#FF3B4E]/10 hover:bg-[#FF3B4E]/16 text-left transition-colors flex items-start gap-3"
                >
                  <Trash2 className="h-4.5 w-4.5 text-[#FF5263] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">
                      Borrar anteriores y reemplazar todo
                    </p>
                    <p className="text-[11px] text-[#C8B2B6] mt-0.5 leading-snug">
                      Elimina la colección anterior y guarda únicamente lo que
                      está ahora en tus playlists y Tus Me Gusta (Flexible).
                    </p>
                  </div>
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-[#C4C4D0] leading-relaxed">
                Se escanearán todas tus playlists y{' '}
                <strong className="text-white">Tus Me Gusta (modo Flexible)</strong>{' '}
                para crear una única lista local sin duplicados. Una vez
                guardada, la app no la olvidará ni gastará más cuota hasta que
                pulses <strong className="text-white">Reconectar / Actualizar</strong>.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/6 text-xs font-medium text-[#B3B3BE] hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => onConfirm('replace')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Escanear ahora</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
