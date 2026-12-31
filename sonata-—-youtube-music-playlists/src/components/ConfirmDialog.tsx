import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  isLoading?: boolean;
  progress?: { completed: number; total: number } | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  details,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'primary',
  isLoading = false,
  progress = null,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isLoading, onCancel]);

  if (!open) return null;

  const progressPct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#111115] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 p-6 pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                variant === 'danger'
                  ? 'bg-red-500/10 text-red-400'
                  : 'bg-[#FF3B4E]/12 text-[#FF3B4E]'
              }`}
            >
              {variant === 'danger' ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <h2
              id="confirm-dialog-title"
              className="text-lg font-semibold text-[#F4F4F6] leading-snug"
            >
              {title}
            </h2>
          </div>
          {!isLoading && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cerrar diálogo"
              className="rounded-lg p-1.5 text-[#9898A6] hover:bg-white/6 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="px-6 pb-6 space-y-4">
          <p className="text-sm text-[#B3B3BE] leading-relaxed">{description}</p>

          {details && details.length > 0 && (
            <div className="rounded-xl bg-[#09090B] border border-white/[0.07] p-3 max-h-40 overflow-y-auto space-y-1.5">
              {details.map((item, idx) => (
                <div
                  key={idx}
                  className="text-xs text-[#9898A6] truncate"
                  title={item}
                >
                  {item}
                </div>
              ))}
            </div>
          )}

          {isLoading && progress && progress.total > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs text-[#9898A6] tabular-nums">
                <span>Actualizando orden en YouTube…</span>
                <span>
                  {progress.completed} / {progress.total}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#FF3B4E] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isLoading}
              className="px-4 py-2 text-sm font-medium rounded-xl text-[#B3B3BE] hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className={`px-4 py-2 text-sm font-semibold rounded-xl text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                variant === 'danger'
                  ? 'bg-red-600 hover:bg-red-500'
                  : 'bg-[#FF3B4E] hover:bg-[#ff5263]'
              }`}
            >
              {isLoading ? 'Aplicando…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
