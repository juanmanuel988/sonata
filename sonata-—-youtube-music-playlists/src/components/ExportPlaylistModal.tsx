import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, FolderOpen, X } from 'lucide-react';
import {
  ExportFormat,
  saveExportToFolderOrDownload,
} from '../lib/exportPlaylist';
import { PlaylistTrack, YouTubePlaylist } from '../lib/youtube';

interface ExportPlaylistModalProps {
  open: boolean;
  playlist: YouTubePlaylist | null;
  tracks: PlaylistTrack[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const FORMAT_OPTIONS: Array<{
  value: ExportFormat;
  title: string;
  description: string;
  icon: React.ReactNode;
}> = [
  {
    value: 'm3u',
    title: 'Playlist M3U8 (.m3u8)',
    description: 'Compatible con VLC, foobar2000, MusicBee y reproductores de PC.',
    icon: <FileText className="h-4 w-4" />,
  },
  {
    value: 'csv',
    title: 'Hoja de cálculo (.csv)',
    description: 'Lista ordenada con título, artista, duración y enlaces para Excel.',
    icon: <FileSpreadsheet className="h-4 w-4" />,
  },
  {
    value: 'json',
    title: 'Respaldo completo (.json)',
    description: 'Copia exacta de estructura, orden y metadatos de la playlist.',
    icon: <FileText className="h-4 w-4" />,
  },
];

export const ExportPlaylistModal: React.FC<ExportPlaylistModalProps> = ({
  open,
  playlist,
  tracks,
  onClose,
  onSuccess,
}) => {
  const [format, setFormat] = useState<ExportFormat>('m3u');
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isExporting, onClose]);

  if (!open || !playlist) return null;

  const playableCount = tracks.filter((t) => !t.isUnavailable && t.videoId).length;

  const handleExport = async (preferFolderPicker: boolean) => {
    setIsExporting(true);
    setError(null);
    try {
      const result = await saveExportToFolderOrDownload(
        playlist,
        tracks,
        format,
        preferFolderPicker
      );
      if (result.method === 'folder') {
        onSuccess(
          `Respaldo «${result.filename}» guardado en la carpeta «${result.folderName}».`
        );
      } else {
        onSuccess(
          `Archivo «${result.filename}» descargado en tu carpeta de Descargas.`
        );
      }
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setIsExporting(false);
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo exportar la playlist.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111115] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h2
              id="export-modal-title"
              className="text-base font-semibold text-white truncate"
            >
              Exportar respaldo de «{playlist.title}»
            </h2>
            <p className="text-xs text-[#8E8E9B] mt-0.5 tabular-nums">
              {playableCount}{' '}
              {playableCount === 1 ? 'canción incluida' : 'canciones incluidas'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-[#9898A6] hover:bg-white/6 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-[#9898A6] leading-relaxed">
            Guarda el listado completo y el orden exacto de tus canciones en una
            carpeta de tu PC para tener respaldo o abrirlo en reproductores
            compatibles.
          </p>

          <div className="space-y-2">
            {FORMAT_OPTIONS.map((opt) => {
              const active = format === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormat(opt.value)}
                  className={`w-full flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'bg-[#FF3B4E]/10 border-[#FF3B4E]/60 text-white'
                      : 'bg-[#09090B] border-white/[0.08] text-[#B3B3BE] hover:border-white/20 hover:text-white'
                  }`}
                >
                  <div className="mt-0.5 text-[#FF5263] shrink-0">{opt.icon}</div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{opt.title}</p>
                    <p className="text-xs text-[#848491] mt-0.5">
                      {opt.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              className="px-4 py-2 text-sm font-medium rounded-xl text-[#B3B3BE] hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => handleExport(false)}
              disabled={isExporting || playableCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-white/8 hover:bg-white/14 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>Descargar archivo</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport(true)}
              disabled={isExporting || playableCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FolderOpen className="h-4 w-4" />
              <span>Guardar en carpeta del PC</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
