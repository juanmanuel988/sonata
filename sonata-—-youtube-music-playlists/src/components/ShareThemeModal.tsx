import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Share2, X } from 'lucide-react';
import {
  encodeThemeToShareUrl,
  SavedUserTheme,
} from '../lib/appearanceStudio';
import { nativeShareOrCopy, triggerHaptic } from '../lib/mobileFeatures';

interface ShareThemeModalProps {
  theme: SavedUserTheme | null;
  onClose: () => void;
  onNotify?: (type: 'info' | 'error', text: string) => void;
}

export const ShareThemeModal: React.FC<ShareThemeModalProps> = ({
  theme,
  onClose,
  onNotify,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => {
    if (!theme) return '';
    return encodeThemeToShareUrl(theme);
  }, [theme]);

  useEffect(() => {
    if (!theme || !shareUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0F0C1B',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [theme, shareUrl]);

  useEffect(() => {
    if (!theme) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [theme, onClose]);

  if (!theme) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      triggerHaptic(10);
      setCopied(true);
      onNotify?.('info', 'Enlace del tema copiado al portapapeles.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('error', 'No se pudo copiar automáticamente.');
    }
  };

  const handleNativeShare = async () => {
    triggerHaptic(12);
    const result = await nativeShareOrCopy({
      title: `Tema Sonata: ${theme.name}`,
      text: `Prueba mi tema visual «${theme.name}» en Sonata`,
      url: shareUrl,
    });
    if (result === 'copied') {
      setCopied(true);
      onNotify?.('info', 'Enlace del tema copiado al portapapeles.');
      window.setTimeout(() => setCopied(false), 1800);
    } else if (result === 'failed') {
      onNotify?.('error', 'No se pudo compartir automáticamente.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Compartir tema con enlace o código QR"
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#101014] shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
              <QrCode className="h-4 w-4 text-[#FF5263]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Compartir «{theme.name}»
              </h3>
              <p className="text-[11px] text-[#8E8E9B]">
                Escanea el QR o envía este enlace directo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white hover:bg-white/8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-center rounded-2xl bg-white p-4">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Código QR para ${theme.name}`}
              className="h-48 w-48 object-contain"
            />
          ) : (
            <div className="h-48 w-48 flex items-center justify-center text-xs text-neutral-500">
              Generando código QR…
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Enlace para compartir el tema"
            className="flex-1 min-w-0 rounded-xl bg-[#09090B] border border-white/10 px-3 py-2 text-[11px] font-[var(--font-mono)] text-[#D4D4DC] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition-colors shrink-0 whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleNativeShare}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>Compartir con apps del teléfono</span>
        </button>
      </div>
    </div>
  );
};
