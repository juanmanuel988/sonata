import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  FileDown,
  MonitorDown,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { downloadWindowsInstallerScript } from '../lib/pcInstaller';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'signin';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isMobile,
    isInIframe,
    install,
  } = usePWAInstall();
  const [guideMode, setGuideMode] = useState<'pc' | 'phone' | null>(null);
  const [downloadedBat, setDownloadedBat] = useState(false);
  const [phoneQrUrl, setPhoneQrUrl] = useState('');
  const [copiedPhoneLink, setCopiedPhoneLink] = useState(false);

  const installShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://sonata.app/';
    return `${window.location.origin}/`;
  }, []);

  useEffect(() => {
    if (guideMode !== 'phone') return;
    let cancelled = false;
    QRCode.toDataURL(installShareUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setPhoneQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPhoneQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [guideMode, installShareUrl]);

  useEffect(() => {
    if (!guideMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideMode(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideMode]);

  if (isInstalled) {
    return null;
  }

  const handlePcInstallClick = async () => {
    if (isInstallable && !isMobile) {
      await install();
      return;
    }
    setGuideMode('pc');
  };

  const handlePhoneInstallClick = async () => {
    if (isInstallable && isMobile) {
      await install();
      return;
    }
    setGuideMode('phone');
  };

  const handleDownloadBat = () => {
    downloadWindowsInstallerScript();
    setDownloadedBat(true);
    window.setTimeout(() => setDownloadedBat(false), 3500);
  };

  const handleCopyPhoneUrl = async () => {
    try {
      await navigator.clipboard.writeText(installShareUrl);
      setCopiedPhoneLink(true);
      window.setTimeout(() => setCopiedPhoneLink(false), 2000);
    } catch {
      // Ignore clipboard permission denials cleanly
    }
  };

  return (
    <>
      {variant === 'signin' ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePhoneInstallClick}
            className="inline-flex items-center gap-2 h-[44px] px-4 rounded-[10px] border border-white/12 bg-[#141418] hover:bg-[#1B1B21] text-xs font-medium text-[#E4E4EC] transition-colors whitespace-nowrap"
          >
            <Smartphone className="h-4 w-4 text-[#FF5263]" />
            <span>Instalar en teléfono</span>
          </button>

          {!isMobile && (
            <>
              <button
                type="button"
                onClick={handlePcInstallClick}
                className="inline-flex items-center gap-2 h-[44px] px-4 rounded-[10px] border border-white/12 bg-[#141418] hover:bg-[#1B1B21] text-xs font-medium text-[#E4E4EC] transition-colors whitespace-nowrap"
              >
                <MonitorDown className="h-4 w-4 text-[#FF5263]" />
                <span>Instalar app en PC</span>
              </button>

              {!isIOS && (
                <button
                  type="button"
                  onClick={handleDownloadBat}
                  title="Descargar archivo instalador para Windows (.bat)"
                  className="inline-flex items-center gap-2 h-[44px] px-3.5 rounded-[10px] border border-white/12 bg-[#141418] hover:bg-[#1B1B21] text-xs font-medium text-[#B3B3BE] hover:text-white transition-colors whitespace-nowrap"
                >
                  <FileDown className="h-4 w-4 text-[#FF5263]" />
                  <span>
                    {downloadedBat ? 'Descargado (.bat)' : 'Archivo (.bat)'}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={isMobile ? handlePhoneInstallClick : handlePcInstallClick}
            title={
              isMobile
                ? 'Instalar Sonata como aplicación en tu teléfono'
                : 'Instalar Sonata como aplicación en tu PC'
            }
            className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#B3B3BE] hover:text-white bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              {isMobile ? (
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#FF5263]" />
              ) : (
                <MonitorDown className="h-3.5 w-3.5 shrink-0 text-[#FF5263]" />
              )}
              <span className="truncate">
                {downloadedBat
                  ? 'Instalador descargado'
                  : isMobile
                  ? 'Instalar en teléfono'
                  : 'Instalar app en PC'}
              </span>
            </span>
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={handlePhoneInstallClick}
              title="Instalar en teléfono (código QR y pasos)"
              aria-label="Instalar en teléfono"
              className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] transition-colors shrink-0"
            >
              <Smartphone className="h-3.5 w-3.5 text-[#FF5263]" />
            </button>
          )}

          {!isIOS && !isMobile && (
            <button
              type="button"
              onClick={handleDownloadBat}
              title="Descargar archivo instalador para Windows (.bat)"
              aria-label="Descargar archivo instalador para Windows (.bat)"
              className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] transition-colors shrink-0"
            >
              <FileDown className="h-3.5 w-3.5 text-[#FF5263]" />
            </button>
          )}
        </div>
      )}

      {guideMode === 'phone' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setGuideMode(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Instalar Sonata en tu teléfono"
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#111115] p-6 shadow-2xl space-y-4 text-left max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-white">
                  Instalar Sonata en tu teléfono
                </h3>
                <p className="text-xs text-[#8E8E9B]">
                  Funciona como app con acceso rápido, barra táctil y música
                  offline sin pasar por tienda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGuideMode(null)}
                aria-label="Cerrar instrucciones para teléfono"
                className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white hover:bg-white/8 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isMobile && phoneQrUrl && (
              <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-4 flex flex-col sm:flex-row items-center gap-4">
                <img
                  src={phoneQrUrl}
                  alt="Código QR para abrir Sonata en el teléfono"
                  className="h-32 w-32 rounded-lg bg-white p-1.5 shrink-0"
                />
                <div className="space-y-2 text-xs text-[#D4D4DC]">
                  <p className="font-semibold text-white">
                    Escanea desde tu teléfono
                  </p>
                  <p className="text-[#9898A6] leading-relaxed">
                    Apunta la cámara de tu Android o iPhone para abrir Sonata y
                    tocar «Instalar en teléfono».
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyPhoneUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white transition-colors"
                  >
                    {copiedPhoneLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Enlace copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copiar enlace</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {isIOS ? (
              <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-4 text-xs text-[#D4D4DC] space-y-2 leading-relaxed">
                <p className="font-semibold text-white">iPhone / iPad (Safari)</p>
                <p>
                  1. Si estás dentro de una vista previa, ábrela primero en
                  Safari.
                </p>
                <p>
                  2. Pulsa el botón <strong>Compartir</strong> en la barra
                  inferior de Safari.
                </p>
                <p>
                  3. Desliza y elige{' '}
                  <strong>Añadir a pantalla de inicio</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {isAndroid || isMobile ? (
                  <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-4 text-xs text-[#D4D4DC] space-y-2 leading-relaxed">
                    <p className="font-semibold text-white">
                      Android (Chrome / Edge / Samsung Internet)
                    </p>
                    {isInIframe && (
                      <p>
                        1. Pulsa <strong>Abrir pestaña directa</strong> abajo
                        para salir de la vista previa.
                      </p>
                    )}
                    <p>
                      {isInIframe ? '2.' : '1.'} Toca el menú{' '}
                      <strong>⋮</strong> arriba a la derecha.
                    </p>
                    <p>
                      {isInIframe ? '3.' : '2.'} Selecciona{' '}
                      <strong>Instalar aplicación</strong> o{' '}
                      <strong>Añadir a pantalla de inicio</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#D4D4DC]">
                    <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-3.5 space-y-1.5 leading-relaxed">
                      <p className="font-semibold text-white">Android (Chrome)</p>
                      <p className="text-[#9898A6]">
                        Menú <strong>⋮</strong> →{' '}
                        <strong>Instalar aplicación</strong>.
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-3.5 space-y-1.5 leading-relaxed">
                      <p className="font-semibold text-white">iPhone (Safari)</p>
                      <p className="text-[#9898A6]">
                        <strong>Compartir</strong> →{' '}
                        <strong>Añadir a pantalla de inicio</strong>.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              {isInIframe && (
                <a
                  href={installShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Abrir pestaña directa</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setGuideMode(null)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {guideMode === 'pc' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setGuideMode(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Instalar Sonata en tu PC"
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#111115] p-6 shadow-2xl space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-white">
                  Instalar Sonata en tu PC
                </h3>
                <p className="text-xs text-[#8E8E9B]">
                  Se abrirá en su propia ventana y se actualizará automáticamente
                  cuando cambie la página.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGuideMode(null)}
                aria-label="Cerrar instrucciones"
                className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white hover:bg-white/8 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {isInIframe ? (
                <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-4 text-xs text-[#D4D4DC] space-y-2 leading-relaxed">
                  <p>
                    <strong>Opción 1 (sin descargas):</strong> Abre Sonata en
                    una pestaña directa de Chrome o Edge y pulsa el icono de
                    instalar en la barra de direcciones.
                  </p>
                  <p>
                    <strong>Opción 2 (archivo para Windows):</strong> Descarga el
                    archivo{' '}
                    <span className="font-[var(--font-mono)] text-white">
                      Instalar-Sonata-PC.bat
                    </span>{' '}
                    y ejecútalo para crear el acceso directo en tu Escritorio y
                    Menú Inicio.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-4 text-xs text-[#D4D4DC] space-y-2 leading-relaxed">
                  <p>
                    <strong>Opción 1 (Chrome / Edge):</strong> Haz clic en el
                    icono de instalar a la derecha de la barra de direcciones (o
                    Menú <strong>⋮</strong> → <strong>Instalar Sonata</strong>).
                  </p>
                  <p>
                    <strong>Opción 2 (archivo para Windows):</strong> Descarga{' '}
                    <span className="font-[var(--font-mono)] text-white">
                      Instalar-Sonata-PC.bat
                    </span>{' '}
                    para crear los accesos directos automáticamente.
                  </p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                {isInIframe && (
                  <a
                    href={installShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Abrir pestaña directa</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleDownloadBat}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#FF3B4E]" />
                  <span>
                    {downloadedBat
                      ? 'Descargado (.bat)'
                      : 'Descargar .bat (Windows)'}
                  </span>
                </button>
              </div>

              <p className="text-[11px] text-[#7E7E8B] leading-relaxed">
                Nota: Chrome o Windows Defender pueden pedir confirmación al
                descargar o abrir un archivo{' '}
                <span className="font-[var(--font-mono)]">.bat</span>; si
                prefieres evitar avisos, usa la Opción 1 desde una pestaña
                directa.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setGuideMode(null)}
              className="w-full py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
