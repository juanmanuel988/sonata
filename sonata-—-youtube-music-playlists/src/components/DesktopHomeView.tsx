import React, { useMemo, useState } from 'react';
import {
  Compass,
  Disc3,
  HardDrive,
  Heart,
  History,
  LayoutGrid,
  ListMusic,
  Music,
  Palette,
  Pause,
  Pin,
  Play,
  Plus,
  Search,
  Shuffle,
  SkipForward,
  Sliders,
  X,
} from 'lucide-react';
import { LocalTrack } from '../lib/localAudio';
import { LocalPlaylist } from '../lib/localStore';
import {
  HomeDesktopPrefs,
  loadPinnedPlaylistIds,
  UserPreferences,
} from '../lib/userPreferences';
import { YouTubePlaylist } from '../lib/youtube';
import { AssistantAction } from '../lib/geminiAssistant';
import { WidgetsWorkspace } from './WidgetsWorkspace';
import { PlayableTrack } from './YouTubePlayerBar';

const FALLBACK_COVER = '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg';

interface DesktopHomeViewProps {
  userId?: string | null;
  userName: string;
  isConnected: boolean;
  playlists: YouTubePlaylist[];
  localPlaylists: LocalPlaylist[];
  localTracks: LocalTrack[];
  recentHistory: PlayableTrack[];
  selectedPlaylist: YouTubePlaylist | null;
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  shufflingPlaylistId: string | null;
  userPrefs: UserPreferences;
  homePrefs: HomeDesktopPrefs;
  sleepMode: 'off' | 'timer' | 'end_of_track';
  sleepRemainingSec: number;
  onSleepTimerChange: (
    mode: 'off' | 'timer' | 'end_of_track',
    remainingSec: number
  ) => void;
  eqBands: [number, number, number, number, number];
  onEqBandsChange: (bands: [number, number, number, number, number]) => void;
  karaokeMode: boolean;
  onToggleKaraoke: () => void;
  onTogglePlayPause: () => void;
  onNextTrack: () => void;
  onPlayTrack: (track: PlayableTrack, queue?: PlayableTrack[]) => void;
  onOpenLibrary: (playlistId?: string) => void;
  onShufflePlaylist: (playlist: YouTubePlaylist) => void;
  onPlayLocalPlaylist: (playlist: LocalPlaylist, shuffle?: boolean) => void;
  onShuffleAllLocal: () => void;
  onOpenExplore: () => void;
  onOpenLocalLibrary: () => void;
  onOpenStudio: () => void;
  onOpenCreatePlaylist: () => void;
  onOpenAllPlaylistsModal: () => void;
  onOpenSettings: (tab?: 'appearance' | 'widgets') => void;
  onOpenSecretDisc: () => void;
  onSaveVoiceNoteToLocal: (
    blob: Blob,
    durationSec: number,
    title: string,
    openInStudio?: boolean
  ) => Promise<void>;
  onPausePlayback: () => void;
  activeTab?: string;
  onExecuteAssistantAction?: (action: AssistantAction) => void;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function getFormattedToday(): string {
  return new Date().toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export const DesktopHomeView: React.FC<DesktopHomeViewProps> = ({
  userId,
  userName,
  isConnected,
  playlists,
  localPlaylists,
  localTracks,
  recentHistory,
  selectedPlaylist,
  currentTrack,
  isPlaying,
  shufflingPlaylistId,
  userPrefs,
  homePrefs,
  sleepMode,
  sleepRemainingSec,
  onSleepTimerChange,
  eqBands,
  onEqBandsChange,
  karaokeMode,
  onToggleKaraoke,
  onTogglePlayPause,
  onNextTrack,
  onPlayTrack,
  onOpenLibrary,
  onShufflePlaylist,
  onPlayLocalPlaylist,
  onShuffleAllLocal,
  onOpenExplore,
  onOpenLocalLibrary,
  onOpenStudio,
  onOpenCreatePlaylist,
  onOpenAllPlaylistsModal,
  onOpenSettings,
  onOpenSecretDisc,
  onSaveVoiceNoteToLocal,
  onPausePlayback,
  activeTab,
  onExecuteAssistantAction,
  onNotify,
}) => {
  const [desktopQuery, setDesktopQuery] = useState('');

  const pinnedIds = useMemo(() => {
    return new Set(loadPinnedPlaylistIds(userId));
  }, [userId, playlists.length, localPlaylists.length]);

  const sortedPlaylists = useMemo(() => {
    const q = desktopQuery.trim().toLowerCase();
    const filtered = q
      ? playlists.filter((p) => p.title.toLowerCase().includes(q))
      : playlists;
    return [...filtered].sort((a, b) => {
      const aPinned = pinnedIds.has(a.id) ? 0 : 1;
      const bPinned = pinnedIds.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      return 0;
    });
  }, [playlists, pinnedIds, desktopQuery]);

  const filteredLocalPlaylists = useMemo(() => {
    const q = desktopQuery.trim().toLowerCase();
    if (!q) return localPlaylists;
    return localPlaylists.filter((lp) => lp.name.toLowerCase().includes(q));
  }, [localPlaylists, desktopQuery]);

  const filteredLocalTracks = useMemo(() => {
    const q = desktopQuery.trim().toLowerCase();
    if (!q) return [];
    return localTracks
      .filter(
        (lt) =>
          lt.title.toLowerCase().includes(q) ||
          lt.artist.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [localTracks, desktopQuery]);

  const latestResumeTrack = useMemo(() => {
    if (currentTrack) return null;
    if (recentHistory.length > 0) return recentHistory[0];
    if (localTracks.length > 0) {
      const first = localTracks[0];
      return {
        id: first.id,
        videoId: first.id,
        title: first.title,
        artist: first.artist,
        thumbnailUrl: '',
        durationSeconds: first.durationSeconds,
        durationFormatted: first.durationFormatted,
        source: 'local',
        localUrl: first.objectUrl,
      } as PlayableTrack;
    }
    return null;
  }, [currentTrack, recentHistory, localTracks]);

  const totalPlaylistsCount = playlists.length + localPlaylists.length;
  const greeting = getGreeting();
  const formattedToday = getFormattedToday();

  const handleOpenCurrentSource = () => {
    if (!currentTrack) return;
    if (currentTrack.source === 'local') {
      onOpenLocalLibrary();
    } else {
      onOpenLibrary(selectedPlaylist?.id);
    }
  };

  return (
    <div className="space-y-8">
      {/* Desktop Top Hero & Instant Search Bar */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-medium text-[#8E8E9B] capitalize">
            Escritorio musical · {formattedToday}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white font-[var(--font-display)] truncate">
            {greeting}, {userName}
          </h1>
          <p className="text-xs text-[#9898A6] tabular-nums">
            {isConnected
              ? `${playlists.length} playlists en la nube · ${localTracks.length} pistas offline · 0 pts al abrir`
              : `Modo sin conexión · ${localTracks.length} pistas locales · ${localPlaylists.length} listas offline`}
          </p>
        </div>

        {/* Instant Zero-Quota Desktop Filter */}
        <div className="w-full lg:w-80 shrink-0 relative">
          <Search className="h-4 w-4 text-[#737380] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={desktopQuery}
            onChange={(e) => setDesktopQuery(e.target.value)}
            placeholder="Buscar en tus playlists o audios locales…"
            aria-label="Buscar en tu escritorio musical"
            className="w-full rounded-xl bg-[#111115] border border-white/[0.09] pl-10 pr-9 py-2.5 text-xs text-white placeholder:text-[#6B6B78] focus:outline-none focus:border-white/25 transition-colors"
          />
          {desktopQuery && (
            <button
              type="button"
              onClick={() => setDesktopQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#8E8E9B] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* Instant Local Track Matches when searching */}
      {desktopQuery.trim() && filteredLocalTracks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-white">
            Pistas locales coincidentes ({filteredLocalTracks.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredLocalTracks.map((lt) => {
              const active =
                currentTrack?.source === 'local' && currentTrack.id === lt.id;
              return (
                <button
                  key={lt.id}
                  type="button"
                  onClick={() =>
                    onPlayTrack(
                      {
                        id: lt.id,
                        videoId: lt.id,
                        title: lt.title,
                        artist: lt.artist,
                        thumbnailUrl: '',
                        durationSeconds: lt.durationSeconds,
                        durationFormatted: lt.durationFormatted,
                        source: 'local',
                        localUrl: lt.objectUrl,
                      },
                      localTracks.map((item) => ({
                        id: item.id,
                        videoId: item.id,
                        title: item.title,
                        artist: item.artist,
                        thumbnailUrl: '',
                        durationSeconds: item.durationSeconds,
                        durationFormatted: item.durationFormatted,
                        source: 'local',
                        localUrl: item.objectUrl,
                      }))
                    )
                  }
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45'
                      : 'bg-[#111115] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="h-10 w-10 rounded-lg bg-[#181820] border border-white/[0.08] flex items-center justify-center shrink-0">
                    {active && isPlaying ? (
                      <Pause className="h-4 w-4 text-[#FF3B4E]" />
                    ) : (
                      <Play className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">
                      {lt.title}
                    </p>
                    <p className="text-[11px] text-[#8E8E9B] truncate tabular-nums">
                      {lt.artist} · {lt.durationFormatted}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Primary Focal Anchor: Live Now Playing (never interrupted) OR Quick Resume */}
      <section aria-label="Reproducción principal">
        {currentTrack ? (
          <div className="rounded-2xl border border-white/[0.09] bg-[#111115] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-xl overflow-hidden bg-[#181820] border border-white/[0.08] shrink-0 flex items-center justify-center">
                {currentTrack.source === 'local' && !currentTrack.thumbnailUrl ? (
                  <Disc3
                    className={`h-10 w-10 text-[#FF3B4E] ${
                      isPlaying ? 'animate-spin' : ''
                    }`}
                  />
                ) : (
                  <img
                    src={currentTrack.thumbnailUrl || FALLBACK_COVER}
                    alt={currentTrack.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-[#FF5263]">
                  {isPlaying ? 'Sonando en segundo plano' : 'En pausa ahora'} ·{' '}
                  {currentTrack.source === 'local'
                    ? 'Música local'
                    : selectedPlaylist?.title || 'Playlist de YouTube'}
                </p>
                <h2 className="text-lg sm:text-xl font-bold text-white truncate">
                  {currentTrack.title}
                </h2>
                <p className="text-xs sm:text-sm text-[#9898A6] truncate tabular-nums">
                  {currentTrack.artist} · {currentTrack.durationFormatted}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onTogglePlayPause}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4 fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    <span>Reanudar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onNextTrack}
                title="Siguiente canción"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-white transition-colors whitespace-nowrap"
              >
                <SkipForward className="h-4 w-4" />
                <span>Siguiente</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCurrentSource}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap"
              >
                <ListMusic className="h-4 w-4" />
                <span>Ver lista</span>
              </button>
            </div>
          </div>
        ) : latestResumeTrack ? (
          <div className="rounded-2xl border border-white/[0.09] bg-[#111115] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="h-20 w-20 rounded-xl overflow-hidden bg-[#181820] border border-white/[0.08] shrink-0 flex items-center justify-center">
                {latestResumeTrack.source === 'local' &&
                !latestResumeTrack.thumbnailUrl ? (
                  <Music className="h-8 w-8 text-[#FF5263]" />
                ) : (
                  <img
                    src={latestResumeTrack.thumbnailUrl || FALLBACK_COVER}
                    alt={latestResumeTrack.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-[#9898A6]">
                  Seguir escuchando ·{' '}
                  {latestResumeTrack.source === 'local'
                    ? 'Audio local'
                    : 'Última sesión'}
                </p>
                <h2 className="text-lg font-bold text-white truncate">
                  {latestResumeTrack.title}
                </h2>
                <p className="text-xs text-[#8E8E9B] truncate tabular-nums">
                  {latestResumeTrack.artist} · {latestResumeTrack.durationFormatted}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onPlayTrack(latestResumeTrack, [latestResumeTrack])}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Reproducir ahora</span>
              </button>
              {localTracks.length > 0 && (
                <button
                  type="button"
                  onClick={onShuffleAllLocal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-white transition-colors whitespace-nowrap"
                >
                  <Shuffle className="h-4 w-4" />
                  <span>Mezcla local</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.09] bg-[#111115] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white">
                Tu escritorio musical está listo
              </h2>
              <p className="text-xs text-[#9898A6] max-w-xl leading-relaxed">
                Elige cualquiera de tus playlists, carga música de tu equipo para
                escuchar sin internet o abre el Estudio para crear tus propios beats.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isConnected ? (
                <button
                  type="button"
                  onClick={onOpenExplore}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Compass className="h-4 w-4" />
                  <span>Explorar música</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onOpenLocalLibrary}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <HardDrive className="h-4 w-4" />
                <span>Cargar música local</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Desktop App Shortcuts */}
      {homePrefs.showQuickApps && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">
              Accesos de escritorio
            </h2>
            <button
              type="button"
              onClick={() => onOpenSettings('appearance')}
              className="text-xs text-[#8E8E9B] hover:text-white transition-colors"
            >
              Personalizar escritorio
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {isConnected && (
              <button
                type="button"
                onClick={() => onOpenLibrary(selectedPlaylist?.id)}
                className="p-4 rounded-xl border border-white/[0.08] bg-[#111115] hover:border-white/25 hover:bg-[#15151C] text-left transition-colors space-y-2.5"
              >
                <ListMusic className="h-5 w-5 text-[#FF5263]" />
                <div>
                  <p className="text-xs font-semibold text-white">
                    Mis playlists
                  </p>
                  <p className="text-[11px] text-[#8E8E9B] tabular-nums">
                    {playlists.length} listas
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenLocalLibrary}
              className="p-4 rounded-xl border border-white/[0.08] bg-[#111115] hover:border-white/25 hover:bg-[#15151C] text-left transition-colors space-y-2.5"
            >
              <HardDrive className="h-5 w-5 text-[#FF5263]" />
              <div>
                <p className="text-xs font-semibold text-white">
                  Música local
                </p>
                <p className="text-[11px] text-[#8E8E9B] tabular-nums">
                  {localTracks.length} pistas · {localPlaylists.length} listas
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenStudio}
              className="p-4 rounded-xl border border-white/[0.08] bg-[#111115] hover:border-white/25 hover:bg-[#15151C] text-left transition-colors space-y-2.5"
            >
              <Sliders className="h-5 w-5 text-[#FF5263]" />
              <div>
                <p className="text-xs font-semibold text-white">Estudio</p>
                <p className="text-[11px] text-[#8E8E9B]">
                  Normal y Experto
                </p>
              </div>
            </button>

            {isConnected && (
              <button
                type="button"
                onClick={onOpenExplore}
                className="p-4 rounded-xl border border-white/[0.08] bg-[#111115] hover:border-white/25 hover:bg-[#15151C] text-left transition-colors space-y-2.5"
              >
                <Compass className="h-5 w-5 text-[#FF5263]" />
                <div>
                  <p className="text-xs font-semibold text-white">Explorar</p>
                  <p className="text-[11px] text-[#8E8E9B]">
                    Buscar y descubrir
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenSettings('appearance')}
              className="p-4 rounded-xl border border-white/[0.08] bg-[#111115] hover:border-white/25 hover:bg-[#15151C] text-left transition-colors space-y-2.5"
            >
              <Palette className="h-5 w-5 text-[#FF5263]" />
              <div>
                <p className="text-xs font-semibold text-white">
                  Estilo y widgets
                </p>
                <p className="text-[11px] text-[#8E8E9B]">
                  {userPrefs.widgetsEnabled
                    ? `${userPrefs.pendingWidgets.length} widgets activos`
                    : 'Colores y módulos'}
                </p>
              </div>
            </button>
          </div>
        </section>
      )}

      {/* Playlists Grid (YouTube + Local Offline Playlists) */}
      {homePrefs.showPlaylists && (
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">
              Tus playlists ({totalPlaylistsCount})
            </h2>
            <div className="flex items-center gap-2">
              {isConnected && playlists.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenAllPlaylistsModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Ver todas</span>
                </button>
              )}
              {isConnected && (
                <button
                  type="button"
                  onClick={onOpenCreatePlaylist}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-white transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva playlist</span>
                </button>
              )}
            </div>
          </div>

          {sortedPlaylists.length === 0 && filteredLocalPlaylists.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-6 text-center space-y-2">
              <p className="text-xs text-[#9898A6]">
                {desktopQuery
                  ? 'No hay playlists que coincidan con tu búsqueda.'
                  : 'Aún no tienes playlists cargadas en este escritorio.'}
              </p>
              <button
                type="button"
                onClick={isConnected ? onOpenCreatePlaylist : onOpenLocalLibrary}
                className="text-xs font-semibold text-[#FF5263] hover:underline"
              >
                {isConnected
                  ? 'Crear primera playlist'
                  : 'Ir a Música local para crear una lista offline'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {sortedPlaylists.slice(0, 8).map((pl) => {
                const isPinned = pinnedIds.has(pl.id);
                const isShuffling = shufflingPlaylistId === pl.id;
                const isSelected = selectedPlaylist?.id === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`group rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#16161E] border-white/25'
                        : 'bg-[#111115] border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenLibrary(pl.id)}
                      className="flex items-center gap-3 min-w-0 text-left"
                    >
                      <div className="h-14 w-14 rounded-lg overflow-hidden bg-[#181820] border border-white/[0.07] shrink-0 flex items-center justify-center">
                        {pl.isSystemLikes ? (
                          <div className="h-full w-full bg-gradient-to-br from-[#FF3B4E]/35 to-[#1A1A22] flex items-center justify-center">
                            <Heart className="h-6 w-6 text-[#FF5263] fill-[#FF5263]" />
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
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm font-semibold text-white truncate">
                          {pl.title}
                        </p>
                        <p className="text-[11px] text-[#8E8E9B] tabular-nums truncate">
                          {pl.itemCount}{' '}
                          {pl.itemCount === 1 ? 'canción' : 'canciones'}
                          {isPinned ? ' · Fijada' : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => onOpenLibrary(pl.id)}
                        className="text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors"
                      >
                        Abrir lista
                      </button>
                      <button
                        type="button"
                        disabled={isShuffling}
                        onClick={() => onShufflePlaylist(pl)}
                        aria-label={`Mezclar ${pl.title}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-[#FF3B4E] text-xs font-medium text-white transition-colors disabled:opacity-50"
                      >
                        {isShuffling ? (
                          <Disc3 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Shuffle className="h-3.5 w-3.5" />
                        )}
                        <span>Aleatorio</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredLocalPlaylists.slice(0, 4).map((lp) => (
                <div
                  key={lp.id}
                  className="rounded-xl border border-white/[0.08] bg-[#111115] hover:border-white/20 p-3.5 flex flex-col justify-between gap-3 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onPlayLocalPlaylist(lp, false)}
                    className="flex items-center gap-3 min-w-0 text-left"
                  >
                    <div className="h-14 w-14 rounded-lg bg-[#181820] border border-white/[0.07] shrink-0 flex items-center justify-center">
                      <HardDrive className="h-6 w-6 text-[#FF5263]" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-semibold text-white truncate">
                        {lp.name}
                      </p>
                      <p className="text-[11px] text-[#8E8E9B] tabular-nums truncate">
                        {lp.trackIds.length} pistas · Playlist local
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={onOpenLocalLibrary}
                      className="text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors"
                    >
                      Ver en Local
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayLocalPlaylist(lp, true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-[#FF3B4E] text-xs font-medium text-white transition-colors"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      <span>Mezclar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recent Listening History */}
      {homePrefs.showRecent && recentHistory.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-[#FF5263]" />
              <span>Reproducidas recientemente</span>
            </h2>
            <span className="text-xs text-[#8E8E9B] tabular-nums">
              {recentHistory.length} canciones
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {recentHistory.slice(0, 8).map((track) => {
              const active =
                currentTrack?.id === track.id &&
                currentTrack?.videoId === track.videoId;
              return (
                <button
                  key={`${track.id}-${track.videoId}`}
                  type="button"
                  onClick={() => onPlayTrack(track, recentHistory)}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45'
                      : 'bg-[#111115] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="h-10 w-10 rounded-lg overflow-hidden bg-[#181820] border border-white/[0.07] shrink-0 flex items-center justify-center">
                    {track.source === 'local' && !track.thumbnailUrl ? (
                      <Music className="h-4 w-4 text-[#FF5263]" />
                    ) : (
                      <img
                        src={track.thumbnailUrl || FALLBACK_COVER}
                        alt={track.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-medium truncate ${
                        active ? 'text-[#FF5263]' : 'text-white'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-[11px] text-[#8E8E9B] truncate">
                      {track.artist}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Modular Widgets Section embedded cleanly inside Desktop Home */}
      {homePrefs.showWidgetsOnHome && (
        <section className="space-y-3 pt-2 border-t border-white/[0.07]">
          {userPrefs.widgetsEnabled ? (
            <WidgetsWorkspace
              userId={userId}
              widgetLayout={userPrefs.widgetLayout}
              activeWidgets={userPrefs.pendingWidgets}
              playlists={playlists}
              localPlaylists={localPlaylists}
              localTracks={localTracks}
              recentHistory={recentHistory}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              activeTab={activeTab}
              sleepMode={sleepMode}
              sleepRemainingSec={sleepRemainingSec}
              onSleepTimerChange={onSleepTimerChange}
              eqBands={eqBands}
              onEqBandsChange={onEqBandsChange}
              karaokeMode={karaokeMode}
              onToggleKaraoke={onToggleKaraoke}
              onSelectPlaylist={(playlistId) => onOpenLibrary(playlistId)}
              onShufflePlaylist={onShufflePlaylist}
              onPlayTrack={onPlayTrack}
              onSaveVoiceNoteToLocal={onSaveVoiceNoteToLocal}
              onPausePlayback={onPausePlayback}
              onOpenLocalLibrary={onOpenLocalLibrary}
              onOpenStudio={onOpenStudio}
              onOpenSettingsWidgets={() => onOpenSettings('widgets')}
              onOpenSecretDisc={onOpenSecretDisc}
              onExecuteAssistantAction={onExecuteAssistantAction}
              onNotify={onNotify}
            />
          ) : (
            <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-white flex items-center gap-2">
                  <Pin className="h-3.5 w-3.5 text-[#FF5263]" />
                  <span>Widgets de escritorio disponibles</span>
                </p>
                <p className="text-[11px] text-[#8E8E9B]">
                  Activa reloj, ecualizador rápido, grabadora de voz, Pomodoro o
                  acordes directamente en tu Inicio sin gastar puntos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSettings('widgets')}
                className="px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Configurar widgets
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
