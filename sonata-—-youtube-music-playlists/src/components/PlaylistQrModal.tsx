import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, Share2, Shuffle, X } from 'lucide-react';
import { nativeShareOrCopy, triggerHaptic } from '../lib/mobileFeatures';

interface PlaylistQrModalProps {
  playlist: { id: string; title: string; itemCount?: number } | null;
  onClose: () => void;
  onNotify?: (type: 'info' | 'error', text: string) => void;
}

export const PlaylistQrModal: React.FC<PlaylistQrModalProps> = ({
  playlist,
  onClose,
  onNotify,
}) => {
  const [autoShuffle, setAutoShuffle] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => {
    if (!playlist || typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    const payload = autoShuffle
      ? `${encodeURIComponent(playlist.id)}&shuffle=1`
      : encodeURIComponent(playlist.id);
    return `${base}#sonata-playlist=${payload}`;
  }, [playlist, autoShuffle]);

  useEffect(() => {
    if (!playlist || !shareUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' },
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
  }, [playlist, shareUrl]);

  useEffect(() => {
    if (!playlist) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playlist, onClose]);

  if (!playlist) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      triggerHaptic(10);
      setCopied(true);
      onNotify?.('info', 'Enlace rápido copiado (puedes grabarlo en una etiqueta NFC).');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('error', 'No se pudo copiar automáticamente.');
    }
  };

  const handleShare = async () => {
    triggerHaptic(12);
    const result = await nativeShareOrCopy({
      title: `Playlist Sonata: ${playlist.title}`,
      text: `Abre y reproduce «${playlist.title}» al instante en Sonata`,
      url: shareUrl,
    });
    if (result === 'copied') {
      setCopied(true);
      onNotify?.('info', 'Enlace rápido copiado.');
      window.setTimeout(() => setCopied(false), 1800);
    } else if (result === 'failed') {
      onNotify?.('error', 'No se pudo compartir automáticamente.');
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    triggerHaptic(10);
    const a = document.createElement('a');
    a.href = qrDataUrl;
    const safeName = playlist.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    a.download = `sonata-qr-${safeName || 'playlist'}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    onNotify?.('info', 'Código QR descargado como imagen PNG.');
  };

  return (
    <div
      className="fixed inset-0 z-[62] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Código QR y enlace NFC de playlist"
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
                QR / NFC · {playlist.title}
              </h3>
              <p className="text-[11px] text-[#8E8E9B]">
                Escanéalo o grábalo en una etiqueta NFC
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
              alt={`Código QR para abrir ${playlist.title}`}
              className="h-52 w-52 object-contain"
            />
          ) : (
            <div className="h-52 w-52 flex items-center justify-center text-xs text-neutral-500">
              Generando QR…
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setAutoShuffle((v) => !v)}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors ${
            autoShuffle
              ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-white'
              : 'bg-[#14141A] border-white/10 text-[#B3B3BE]'
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Shuffle className="h-3.5 w-3.5 text-[#FF5263]" />
            <span>Reproducir en aleatorio al abrir</span>
          </span>
          <span className="text-[11px] font-bold">
            {autoShuffle ? 'SÍ' : 'NO'}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Enlace NFC o QR de la playlist"
            className="flex-1 min-w-0 rounded-xl bg-[#09090B] border border-white/10 px-3 py-2 text-[11px] font-[var(--font-mono)] text-[#D4D4DC] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadQr}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/[0.12] text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Guardar PNG</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Compartir</span>
          </button>
        </div>
      </div>
    </div>
  );
};
