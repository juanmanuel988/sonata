import React, { useEffect, useMemo, useState } from 'react';
import {
  Disc3,
  Heart,
  Link2,
  ListMusic,
  Plus,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import { YouTubePlaylist } from '../lib/youtube';

interface PlaylistSelectorModalProps {
  open: boolean;
  playlists: YouTubePlaylist[];
  selectedPlaylistId: string | null;
  shufflingPlaylistId: string | null;
  onSelectPlaylist: (playlistId: string) => void;
  onShufflePlaylist: (playlist: YouTubePlaylist) => void;
  onCreatePlaylist: () => void;
  onImportPlaylist: () => void;
  onClose: () => void;
}

const FALLBACK_COVER =
  '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg';

export const PlaylistSelectorModal: React.FC<PlaylistSelectorModalProps> = ({
  open,
  playlists,
  selectedPlaylistId,
  shufflingPlaylistId,
  onSelectPlaylist,
  onShufflePlaylist,
  onCreatePlaylist,
  onImportPlaylist,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.channelTitle.toLowerCase().includes(q)
    );
  }, [playlists, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar playlist"
    >
      <div
        className="w-full max-w-3xl max-h-[85dvh] rounded-2xl border border-white/[0.1] bg-[#101014] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#FF3B4E]/15 border border-[#FF3B4E]/35 flex items-center justify-center shrink-0">
              <ListMusic className="h-4 w-4 text-[#FF5263]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white tracking-tight">
                Seleccionar playlist
              </h2>
              <p className="text-xs text-[#8E8E9B] tabular-nums">
                {playlists.length}{' '}
                {playlists.length === 1 ? 'lista disponible' : 'listas disponibles'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onImportPlaylist();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Abrir enlace</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onCreatePlaylist();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nueva</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar selector de playlists"
              className="p-2 rounded-lg text-[#8E8E9B] hover:bg-white/8 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search bar */}
        <div className="px-5 py-3 border-b border-white/[0.06] bg-[#0C0C10]">
          <div className="relative">
            <Search className="h-4 w-4 text-[#737380] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar entre tus playlists por nombre o canal…"
              autoFocus
              className="w-full rounded-xl bg-[#14141A] border border-white/[0.09] pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#737380] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Playlist Cards Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-white">
                {playlists.length === 0
                  ? 'No hay playlists cargadas todavía'
                  : `No encontramos listas con «${query}»`}
              </p>
              <p className="text-xs text-[#8E8E9B]">
                Prueba otro nombre o crea una lista nueva.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filtered.map((pl) => {
                const isSelected = selectedPlaylistId === pl.id;
                const isShuffling = shufflingPlaylistId === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                      isSelected
                        ? 'bg-[#FF3B4E]/12 border-[#FF3B4E]/50 text-white'
                        : 'bg-[#15151B] border-white/[0.07] hover:border-white/20 hover:bg-[#191922] text-[#E4E4EC]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPlaylist(pl.id);
                        onClose();
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <div className="h-12 w-12 rounded-lg overflow-hidden bg-[#181820] border border-white/[0.08] shrink-0 flex items-center justify-center">
                        {pl.isSystemLikes ? (
                          <div className="h-full w-full bg-gradient-to-br from-[#FF3B4E]/35 to-[#1A1A22] flex items-center justify-center">
                            <Heart className="h-5 w-5 text-[#FF5263] fill-[#FF5263]" />
                          </div>
                        ) : (
                          <img
                            src={pl.thumbnailUrl || FALLBACK_COVER}
                            alt={pl.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate text-white">
                          {pl.title}
                        </p>
                        <p className="text-xs text-[#8E8E9B] tabular-nums truncate mt-0.5">
                          {pl.itemCount}{' '}
                          {pl.itemCount === 1 ? 'canción' : 'canciones'}
                          {pl.isSystemLikes
                            ? ' · Likes'
                            : pl.isTempMix
                            ? ' · Temporal'
                            : pl.isExternal
                            ? ' · Enlace'
                            : ''}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onShufflePlaylist(pl);
                        onClose();
                      }}
                      disabled={isShuffling}
                      title={`Reproducir «${pl.title}» en aleatorio`}
                      aria-label={`Reproducir ${pl.title} en aleatorio`}
                      className="p-2.5 rounded-lg bg-white/[0.05] hover:bg-[#FF3B4E] text-[#B3B3BE] hover:text-white transition-colors shrink-0"
                    >
                      {isShuffling ? (
                        <Disc3 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Shuffle className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
