import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

interface PwaUpdateBannerProps {
  hasPlayerBar: boolean;
}

export const PwaUpdateBanner: React.FC<PwaUpdateBannerProps> = ({
  hasPlayerBar,
}) => {
  const [visible, setVisible] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const onAvailable = () => {
      setVisible(true);
    };
    window.addEventListener('sonata-pwa-update-available', onAvailable);
    return () => {
      window.removeEventListener('sonata-pwa-update-available', onAvailable);
    };
  }, []);

  if (!visible) return null;

  const handleApply = async () => {
    setUpdating(true);
    try {
      if (window.__SONATA_APPLY_SW_UPDATE__) {
        await window.__SONATA_APPLY_SW_UPDATE__();
      } else {
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-[48] ${
        hasPlayerBar ? 'bottom-[86px] sm:bottom-[90px]' : 'bottom-4'
      }`}
    >
      <div className="rounded-2xl border border-[#FF3B4E]/45 bg-[#13131A]/96 backdrop-blur-xl shadow-[0_14px_38px_rgba(0,0,0,0.75)] p-3.5 flex items-center gap-3">
        <div className="h-9 w-9 rounded-xl bg-[#FF3B4E]/15 border border-[#FF3B4E]/35 flex items-center justify-center shrink-0">
          <RefreshCw
            className={`h-4 w-4 text-[#FF5263] ${updating ? 'animate-spin' : ''}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white">
            Nueva versión disponible
          </p>
          <p className="text-[11px] text-[#9E9EAB] leading-snug">
            Actualiza Sonata para aplicar las últimas mejoras.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={updating}
            onClick={handleApply}
            className="px-3 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-[11px] font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {updating ? 'Cargando…' : 'Actualizar'}
          </button>
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Cerrar aviso de actualización"
            className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white hover:bg-white/8 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
