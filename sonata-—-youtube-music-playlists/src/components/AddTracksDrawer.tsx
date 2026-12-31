import React, { useState } from 'react';
import { Check, Music2, Play, Plus, Search, X } from 'lucide-react';
import {
  addTrackToPlaylist,
  searchMusicVideos,
  YouTubePlaylist,
  YouTubeSearchResult,
} from '../lib/youtube';

interface AddTracksDrawerProps {
  open: boolean;
  playlist: YouTubePlaylist | null;
  token: string;
  onClose: () => void;
  onTrackAdded: () => void;
  onPreviewTrack: (track: {
    videoId: string;
    title: string;
    artist: string;
    thumbnailUrl: string;
    durationSeconds: number;
    durationFormatted: string;
  }) => void;
  onAuthError: () => void;
}

export const AddTracksDrawer: React.FC<AddTracksDrawerProps> = ({
  open,
  playlist,
  token,
  onClose,
  onTrackAdded,
  onPreviewTrack,
  onAuthError,
}) => {
  const [query, setQuery] = useState('');
  const [musicOnly, setMusicOnly] = useState(true);
  const [results, setResults] = useState<YouTubeSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [pendingTrack, setPendingTrack] = useState<YouTubeSearchResult | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  if (!open || !playlist) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setIsSearching(true);
    setError(null);
    setHasSearched(true);
    try {
      const items = await searchMusicVideos(token, query, musicOnly);
      setResults(items);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        onAuthError();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la búsqueda en YouTube.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  const confirmAndAdd = async (track: YouTubeSearchResult) => {
    setAddingId(track.videoId);
    setError(null);
    try {
      await addTrackToPlaylist(token, playlist.id, track.videoId);
      setAddedIds((prev) => new Set(prev).add(track.videoId));
      setPendingTrack(null);
      onTrackAdded();
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        onAuthError();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Error al añadir la canción a la playlist.'
      );
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/70 backdrop-blur-xs">
      <div
        className="w-full max-w-xl bg-[#101014] border-l border-white/10 h-full flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Buscar música para añadir a la playlist"
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white truncate">
              Añadir canciones a «{playlist.title}»
            </h2>
            <p className="text-xs text-[#8E8E9B] mt-0.5">
              Busca pistas en YouTube Music y agrégalas al final de tu lista.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de búsqueda"
            className="rounded-lg p-2 text-[#9898A6] hover:bg-white/6 hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="p-6 pb-4 space-y-3 border-b border-white/[0.07]">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#737380] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Artista, canción o álbum…"
                autoFocus
                className="w-full rounded-xl bg-[#09090B] border border-white/10 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-[#5F5F6E] focus:outline-none focus:border-[#FF3B4E]"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !query.trim()}
              className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isSearching ? 'Buscando…' : 'Buscar'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#09090B] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setMusicOnly(true)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  musicOnly
                    ? 'bg-white/12 text-white'
                    : 'text-[#8E8E9B] hover:text-white'
                }`}
              >
                Solo Música
              </button>
              <button
                type="button"
                onClick={() => setMusicOnly(false)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  !musicOnly
                    ? 'bg-white/12 text-white'
                    : 'text-[#8E8E9B] hover:text-white'
                }`}
              >
                Todo YouTube
              </button>
            </div>
            {results.length > 0 && (
              <span className="text-xs text-[#8E8E9B] tabular-nums">
                {results.length} resultados
              </span>
            )}
          </div>
        </form>

        {pendingTrack && (
          <div className="mx-6 mt-4 rounded-xl bg-[#16161D] border border-[#FF3B4E]/40 p-4 space-y-3">
            <p className="text-xs text-[#E4E4EC]">
              ¿Confirmas añadir <strong className="text-white">{pendingTrack.title}</strong> a la playlist{' '}
              <strong className="text-white">{playlist.title}</strong>?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingTrack(null)}
                disabled={addingId === pendingTrack.videoId}
                className="px-3 py-1.5 text-xs font-medium rounded-lg text-[#B3B3BE] hover:bg-white/6 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => confirmAndAdd(pendingTrack)}
                disabled={addingId === pendingTrack.videoId}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-white disabled:opacity-60"
              >
                {addingId === pendingTrack.videoId
                  ? 'Añadiendo…'
                  : 'Confirmar y añadir'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mx-6 mt-4 rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-1.5">
          {isSearching ? (
            Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.02] animate-pulse"
              >
                <div className="h-11 w-11 rounded-lg bg-white/8 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-white/8" />
                  <div className="h-3 w-1/3 rounded bg-white/6" />
                </div>
              </div>
            ))
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4 space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-white/5 flex items-center justify-center text-[#8E8E9B]">
                <Music2 className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-white">
                {hasSearched
                  ? 'No encontramos canciones para esa búsqueda'
                  : 'Encuentra tu próxima canción'}
              </p>
              <p className="text-xs text-[#8E8E9B] max-w-xs">
                {hasSearched
                  ? 'Prueba con otro artista, título o cambia al filtro «Todo YouTube».'
                  : 'Escribe el nombre de una canción o artista arriba para buscar directamente en el catálogo de YouTube.'}
              </p>
            </div>
          ) : (
            results.map((item) => {
              const isAdded = addedIds.has(item.videoId);
              return (
                <div
                  key={item.videoId}
                  className="group flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onPreviewTrack(item)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    title="Escuchar vista previa"
                  >
                    <div className="relative h-11 w-11 rounded-lg overflow-hidden bg-[#181820] shrink-0">
                      <img
                        src={
                          item.thumbnailUrl ||
                          '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg'
                        }
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="h-4 w-4 text-white fill-white" />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#F4F4F6] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#8E8E9B] truncate">
                        {item.artist}
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-[var(--font-mono)] tabular-nums">
                          {item.durationFormatted}
                        </span>
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPendingTrack(item)}
                    disabled={addingId === item.videoId}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isAdded
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                        : 'bg-white/8 hover:bg-[#FF3B4E] text-white'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Añadida</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Añadir</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
