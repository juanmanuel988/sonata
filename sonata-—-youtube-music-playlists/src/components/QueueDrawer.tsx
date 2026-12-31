import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  HardDrive,
  ListMusic,
  LocateFixed,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { PlayableTrack } from './YouTubePlayerBar';

const FALLBACK_COVER =
  '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg';

type QueueTab = 'upcoming' | 'played' | 'all';

interface QueueDrawerProps {
  open: boolean;
  queue: PlayableTrack[];
  currentIndex: number;
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  currentTime?: number;
  duration?: number;
  shuffle?: boolean;
  onSelectTrack: (track: PlayableTrack, index: number) => void;
  onMoveTrack: (fromIndex: number, toIndex: number) => void;
  onRemoveTrack: (index: number) => void;
  onClearUpcoming: () => void;
  onShuffleUpcoming?: () => void;
  onRestoreOriginal?: () => void;
  onTogglePlay?: () => void;
  onSeek?: (seconds: number) => void;
  onClose: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatTotalDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 min';
  const totalMins = Math.round(seconds / 60);
  if (totalMins < 60) return `${Math.max(1, totalMins)} min`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
}

const TrackArtwork: React.FC<{
  track: PlayableTrack;
  sizeClass: string;
  iconClass?: string;
}> = ({ track, sizeClass, iconClass = 'h-4 w-4' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [track.thumbnailUrl, track.id]);

  if (track.source === 'local') {
    return (
      <div
        className={`${sizeClass} rounded-lg bg-[var(--sonata-elevated)] border border-white/10 flex items-center justify-center shrink-0`}
      >
        <HardDrive className={`${iconClass} text-[var(--sonata-accent-tint)]`} />
      </div>
    );
  }

  if (failed || !track.thumbnailUrl) {
    return (
      <div
        className={`${sizeClass} rounded-lg bg-gradient-to-br from-[#23232e] to-[#14141b] border border-white/[0.08] flex items-center justify-center shrink-0`}
      >
        <Music2 className={`${iconClass} text-[#8E8E9B]`} />
      </div>
    );
  }

  return (
    <img
      src={track.thumbnailUrl || FALLBACK_COVER}
      alt={track.title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-lg object-cover bg-[var(--sonata-elevated)] shrink-0`}
    />
  );
};

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  open,
  queue,
  currentIndex,
  currentTrack,
  isPlaying,
  currentTime = 0,
  duration = 0,
  shuffle = false,
  onSelectTrack,
  onMoveTrack,
  onRemoveTrack,
  onClearUpcoming,
  onShuffleUpcoming,
  onRestoreOriginal,
  onTogglePlay,
  onSeek,
  onClose,
}) => {
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<QueueTab>('upcoming');
  const [query, setQuery] = useState('');
  const [heroArtFailed, setHeroArtFailed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const currentRowRef = useRef<HTMLDivElement | null>(null);

  const jumpToCurrent = () => {
    setQuery('');
    setActiveTab('all');
    window.setTimeout(() => {
      currentRowRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
  };

  useEffect(() => {
    setHeroArtFailed(false);
  }, [currentTrack?.thumbnailUrl, currentTrack?.id]);

  // Close with Escape when drawer is open
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (query) {
          setQuery('');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, query, onClose]);

  const playedItems = useMemo(
    () =>
      currentIndex > 0
        ? queue.slice(0, currentIndex).map((item, idx) => ({ item, idx }))
        : [],
    [queue, currentIndex]
  );

  const upcomingItems = useMemo(
    () =>
      currentIndex >= 0
        ? queue
            .slice(currentIndex + 1)
            .map((item, offset) => ({ item, idx: currentIndex + 1 + offset }))
        : queue.map((item, idx) => ({ item, idx })),
    [queue, currentIndex]
  );

  const allItems = useMemo(
    () => queue.map((item, idx) => ({ item, idx })),
    [queue]
  );

  // Switch away from an empty played tab automatically when a new queue loads
  useEffect(() => {
    if (activeTab === 'played' && playedItems.length === 0) {
      setActiveTab('upcoming');
    }
  }, [activeTab, playedItems.length]);

  const normalizedQuery = query.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const visibleItems = useMemo(() => {
    const base =
      activeTab === 'played'
        ? playedItems
        : activeTab === 'all'
        ? allItems
        : upcomingItems;

    if (!normalizedQuery) return base;
    return base.filter(
      ({ item }) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.artist.toLowerCase().includes(normalizedQuery)
    );
  }, [activeTab, playedItems, upcomingItems, allItems, normalizedQuery]);

  const safeDuration = Math.max(
    duration || currentTrack?.durationSeconds || 0,
    1
  );
  const clampedTime = Math.min(Math.max(currentTime, 0), safeDuration);
  const progressPct =
    currentTrack && safeDuration > 0 ? (clampedTime / safeDuration) * 100 : 0;

  const remainingSeconds = useMemo(() => {
    const currentLeft =
      currentTrack && (duration || currentTrack.durationSeconds) > 0
        ? Math.max(0, safeDuration - clampedTime)
        : 0;
    const upcomingTotal = upcomingItems.reduce(
      (sum, { item }) => sum + (item.durationSeconds || 0),
      0
    );
    return currentLeft + upcomingTotal;
  }, [currentTrack, duration, safeDuration, clampedTime, upcomingItems]);

  const nextEntry = upcomingItems[0] ?? null;

  if (!open) return null;

  const renderRow = (item: PlayableTrack, idx: number) => {
    const isCurrent = idx === currentIndex;
    const isPlayed = currentIndex > 0 && idx < currentIndex;
    const isDragging = draggedIdx === idx;
    const isDragTarget =
      dragOverIdx === idx && draggedIdx !== null && draggedIdx !== idx;
    const canDrag = !isSearching && queue.length > 1;

    return (
      <div
        ref={isCurrent ? currentRowRef : undefined}
        key={`${item.id}_${idx}`}
        draggable={canDrag}
        onDragStart={() => {
          if (!canDrag) return;
          setDraggedIdx(idx);
        }}
        onDragOver={(e) => {
          if (!canDrag) return;
          e.preventDefault();
          if (dragOverIdx !== idx) setDragOverIdx(idx);
        }}
        onDrop={(e) => {
          if (!canDrag) return;
          e.preventDefault();
          if (draggedIdx !== null && draggedIdx !== idx) {
            onMoveTrack(draggedIdx, idx);
          }
          setDraggedIdx(null);
          setDragOverIdx(null);
        }}
        onDragEnd={() => {
          setDraggedIdx(null);
          setDragOverIdx(null);
        }}
        className={`group relative flex items-center gap-2.5 px-4 py-2.5 transition-colors duration-150 ${
          isDragging ? 'opacity-35 scale-[0.99]' : ''
        } ${
          isDragTarget
            ? 'bg-[var(--sonata-accent-soft)] before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-[var(--sonata-accent)]'
            : isCurrent
            ? 'bg-[var(--sonata-accent-soft)]'
            : isPlayed
            ? 'opacity-72 hover:opacity-100 hover:bg-white/[0.04]'
            : 'hover:bg-white/[0.04]'
        }`}
      >
        {canDrag ? (
          <span
            title="Arrastra para mover"
            aria-hidden="true"
            className="text-[#52525E] group-hover:text-[#9898A6] cursor-grab active:cursor-grabbing shrink-0 transition-colors"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        ) : (
          <span className="w-3.5 shrink-0" aria-hidden="true" />
        )}

        <button
          type="button"
          onClick={() => onSelectTrack(item, idx)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)]"
        >
          {/* Index / Hover Play / Active EQ indicator */}
          <span className="w-5 flex items-center justify-center shrink-0">
            {isCurrent && isPlaying ? (
              <span
                className="inline-flex items-end gap-[2px] h-3"
                aria-label="Reproduciendo"
              >
                <span className="w-[2.5px] h-full rounded-full bg-[var(--sonata-accent)] eq-bar-1" />
                <span className="w-[2.5px] h-full rounded-full bg-[var(--sonata-accent)] eq-bar-2" />
                <span className="w-[2.5px] h-full rounded-full bg-[var(--sonata-accent)] eq-bar-3" />
              </span>
            ) : (
              <>
                <span
                  className={`text-[11px] font-[var(--font-mono)] tabular-nums group-hover:hidden ${
                    isCurrent
                      ? 'text-[var(--sonata-accent-tint)] font-semibold'
                      : 'text-[#737380]'
                  }`}
                >
                  {idx + 1}
                </span>
                <Play className="h-3.5 w-3.5 text-white fill-current hidden group-hover:block" />
              </>
            )}
          </span>

          <TrackArtwork track={item} sizeClass="h-10 w-10" />

          <div className="min-w-0 flex-1">
            <p
              className={`text-[13px] font-medium truncate leading-snug ${
                isCurrent ? 'text-[var(--sonata-accent-tint)]' : 'text-[#F4F4F6]'
              }`}
            >
              {item.title}
            </p>
            <p className="text-[11.5px] text-[#8E8E9B] truncate mt-0.5">
              {item.artist}
            </p>
          </div>
        </button>

        {/* Right slot: duration by default, crisp controls on hover/focus */}
        <div className="flex items-center justify-end shrink-0 min-w-[44px]">
          {item.durationFormatted && (
            <span className="hidden sm:inline text-[11px] font-[var(--font-mono)] tabular-nums text-[#7E7E8B] group-hover:hidden group-focus-within:hidden">
              {item.durationFormatted}
            </span>
          )}

          <div className="flex items-center gap-0.5 sm:hidden sm:group-hover:flex sm:group-focus-within:flex">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => onMoveTrack(idx, idx - 1)}
              title="Subir en la sesión"
              aria-label={`Subir ${item.title}`}
              className="p-1.5 rounded-md text-[#8E8E9B] hover:text-white hover:bg-white/[0.08] disabled:opacity-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)] transition-colors"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={idx === queue.length - 1}
              onClick={() => onMoveTrack(idx, idx + 1)}
              title="Bajar en la sesión"
              aria-label={`Bajar ${item.title}`}
              className="p-1.5 rounded-md text-[#8E8E9B] hover:text-white hover:bg-white/[0.08] disabled:opacity-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)] transition-colors"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRemoveTrack(idx)}
              title="Quitar de la sesión"
              aria-label={`Quitar ${item.title}`}
              className="p-1.5 rounded-md text-[#8E8E9B] hover:text-red-300 hover:bg-red-500/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/68 backdrop-blur-sm sonata-backdrop-enter"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Cola de reproducción de sesión"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[440px] h-full bg-[var(--sonata-sidebar)] border-l border-white/[0.09] flex flex-col shadow-[0_0_80px_rgba(0,0,0,0.85)] sonata-drawer-enter"
      >
        {/* Top Header */}
        <header className="px-5 pt-4 pb-3.5 border-b border-white/[0.07] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-tight text-white leading-tight truncate">
              Cola de reproducción
            </h2>
            <p className="mt-1 text-[11.5px] text-[#8E8E9B] tabular-nums truncate">
              {queue.length} {queue.length === 1 ? 'pista' : 'pistas'}
              {remainingSeconds > 0
                ? ` · ${formatTotalDuration(remainingSeconds)} restantes`
                : ''}
              {shuffle ? ' · Aleatorio sin repetir' : ''}
              {' · Solo local'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar cola"
            className="p-1.5 -mr-1 rounded-lg text-[#9898A6] hover:text-white hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Atmospheric Now Playing Hero */}
        {currentTrack && (
          <section className="px-4 pt-3.5 pb-2 shrink-0">
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[var(--sonata-card)]">
              {/* Blurred cover art backdrop */}
              {currentTrack.source !== 'local' &&
                currentTrack.thumbnailUrl &&
                !heroArtFailed && (
                  <img
                    src={currentTrack.thumbnailUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroArtFailed(true)}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-125 blur-2xl opacity-30"
                  />
                )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0F]/95 via-[#0B0B0F]/72 to-[#0B0B0F]/55"
              />

              <div className="relative p-3.5 space-y-3">
                <div className="flex items-center gap-3.5">
                  <div className="relative shrink-0 shadow-[0_8px_24px_rgba(0,0,0,0.55)] rounded-lg">
                    <TrackArtwork
                      track={currentTrack}
                      sizeClass="h-14 w-14"
                      iconClass="h-5 w-5"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--sonata-accent-tint)]">
                      {isPlaying && (
                        <span
                          className="inline-flex items-end gap-[2px] h-2.5"
                          aria-hidden="true"
                        >
                          <span className="w-[2px] h-full rounded-full bg-[var(--sonata-accent)] eq-bar-1" />
                          <span className="w-[2px] h-full rounded-full bg-[var(--sonata-accent)] eq-bar-2" />
                          <span className="w-[2px] h-full rounded-full bg-[var(--sonata-accent)] eq-bar-3" />
                        </span>
                      )}
                      <span>{isPlaying ? 'Sonando ahora' : 'En pausa'}</span>
                    </div>
                    <p className="mt-0.5 text-[14px] font-semibold text-white truncate leading-snug">
                      {currentTrack.title}
                    </p>
                    <p className="text-[12px] text-[#C4C4D0] truncate">
                      {currentTrack.artist}
                    </p>
                  </div>

                  {onTogglePlay && (
                    <button
                      type="button"
                      onClick={onTogglePlay}
                      aria-label={
                        isPlaying ? 'Pausar reproducción' : 'Reanudar reproducción'
                      }
                      className="h-9 w-9 rounded-full bg-[var(--sonata-accent)] hover:bg-[var(--sonata-accent-hover)] text-[var(--sonata-on-accent)] flex items-center justify-center shrink-0 shadow-lg transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4 fill-current" />
                      ) : (
                        <Play className="h-4 w-4 fill-current ml-0.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Live Seek / Progress Bar */}
                {(duration > 0 || currentTrack.durationSeconds > 0) && (
                  <div className="flex items-center gap-2.5">
                    <span className="text-[10.5px] font-[var(--font-mono)] tabular-nums text-[#A8A8B5] w-9 text-left shrink-0">
                      {formatTime(clampedTime)}
                    </span>
                    <div className="relative flex-1 h-4 flex items-center group">
                      <div className="w-full h-[3px] rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full bg-[var(--sonata-accent)] rounded-full transition-[width] duration-150"
                          style={{ width: `${Math.min(100, progressPct)}%` }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={safeDuration}
                        step={0.5}
                        value={clampedTime}
                        aria-label="Posición de reproducción en la cola"
                        onChange={(e) => onSeek?.(Number(e.target.value))}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                    <span className="text-[10.5px] font-[var(--font-mono)] tabular-nums text-[#A8A8B5] w-9 text-right shrink-0">
                      {formatTime(safeDuration)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Segmented Tabs + Search + Session Actions */}
        {queue.length > 0 && (
          <div className="shrink-0 border-b border-white/[0.07]">
            {/* Underline Tabs */}
            <nav
              aria-label="Secciones de la cola"
              className="px-4 flex items-center gap-5"
            >
              {(
                [
                  {
                    id: 'upcoming' as QueueTab,
                    label: 'Siguientes',
                    count: upcomingItems.length,
                  },
                  {
                    id: 'played' as QueueTab,
                    label: 'Ya escuchadas',
                    count: playedItems.length,
                  },
                  {
                    id: 'all' as QueueTab,
                    label: 'Todo',
                    count: allItems.length,
                  },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                const disabled = tab.id === 'played' && tab.count === 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative py-2.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:text-white ${
                      active
                        ? 'text-white'
                        : disabled
                        ? 'text-[#52525E] cursor-not-allowed'
                        : 'text-[#8E8E9B] hover:text-[#D4D4DC]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`ml-1.5 font-[var(--font-mono)] tabular-nums text-[11px] ${
                        active ? 'text-[var(--sonata-accent-tint)]' : 'text-[#6A6A77]'
                      }`}
                    >
                      {tab.count}
                    </span>
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--sonata-accent)]" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Compact Search + Actions Row */}
            <div className="px-4 pb-3 pt-2 space-y-2.5">
              {queue.length > 6 && (
                <div className="relative">
                  <Search className="pointer-events-none h-3.5 w-3.5 text-[#737380] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar canción o artista en esta cola…"
                    className="w-full h-8 pl-8 pr-8 rounded-lg bg-[#09090B]/70 border border-white/[0.08] text-[12px] text-white placeholder:text-[#6E6E7B] focus:outline-none focus:border-white/25 transition-colors"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#8E8E9B] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5 overflow-x-auto">
                {currentTrack && queue.length > 5 && (
                  <button
                    type="button"
                    onClick={jumpToCurrent}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-[11px] font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)]"
                  >
                    <LocateFixed className="h-3 w-3 text-[var(--sonata-accent-tint)]" />
                    <span>Ir a actual</span>
                  </button>
                )}
                {onShuffleUpcoming && upcomingItems.length > 1 && (
                  <button
                    type="button"
                    onClick={onShuffleUpcoming}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-[11px] font-medium text-[#E0E0E8] hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)]"
                  >
                    <Shuffle className="h-3 w-3 text-[var(--sonata-accent-tint)]" />
                    <span>Mezclar siguientes</span>
                  </button>
                )}
                {onRestoreOriginal && (
                  <button
                    type="button"
                    onClick={onRestoreOriginal}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-[11px] font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restaurar orden</span>
                  </button>
                )}
                {upcomingItems.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearUpcoming}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-red-500/12 text-[11px] font-medium text-[#9898A6] hover:text-red-300 transition-colors whitespace-nowrap shrink-0 ml-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                  >
                    Limpiar siguientes
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Track List */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {queue.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center px-8 text-center">
              <div className="h-12 w-12 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center mb-3.5">
                <ListMusic className="h-5 w-5 text-[#7E7E8B]" />
              </div>
              <p className="text-[14px] font-medium text-white">
                Tu cola de sesión está vacía
              </p>
              <p className="mt-1.5 text-[12px] text-[#8E8E9B] max-w-[260px] leading-relaxed">
                Reproduce cualquier lista para crear una copia local editable sin modificar YouTube.
              </p>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-[13px] font-medium text-[#D4D4DC]">
                {isSearching
                  ? 'Sin coincidencias en esta sección'
                  : activeTab === 'upcoming'
                  ? 'No quedan canciones siguientes en esta vuelta'
                  : 'Todavía no hay canciones escuchadas'}
              </p>
              {isSearching && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="mt-3 text-[12px] font-medium text-[var(--sonata-accent-tint)] hover:underline"
                >
                  Limpiar búsqueda
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.045]">
              {visibleItems.map(({ item, idx }) => renderRow(item, idx))}
            </div>
          )}
        </div>

        {/* Clean Footer */}
        {nextEntry && (
          <footer className="px-5 py-3 border-t border-white/[0.07] bg-[var(--sonata-bg)]/80 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTrack(nextEntry.item, nextEntry.idx)}
              className="min-w-0 flex-1 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)] rounded"
            >
              <p className="text-[10.5px] font-medium text-[#7E7E8B]">
                A continuación
              </p>
              <p className="text-[12px] font-medium text-[#E8E8EE] group-hover:text-white truncate">
                {nextEntry.item.title}{' '}
                <span className="text-[#8E8E9B] font-normal">
                  · {nextEntry.item.artist}
                </span>
              </p>
            </button>
            <span className="text-[11px] font-[var(--font-mono)] tabular-nums text-[#7E7E8B] shrink-0">
              {upcomingItems.length} en espera
            </span>
          </footer>
        )}
      </aside>
    </div>
  );
};
