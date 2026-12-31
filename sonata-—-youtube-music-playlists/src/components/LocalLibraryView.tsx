import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  BarChart3,
  Check,
  Edit3,
  FolderOpen,
  HardDrive,
  ListMusic,
  ListPlus,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Shuffle,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatFileSize,
  loadLocalAudioFiles,
  LocalTrack,
  revokeLocalTracks,
} from '../lib/localAudio';
import {
  detectAudioBpmFromUrl,
  getListeningStats,
  LocalPlaylist,
  resetListeningStats,
  updateLocalTrackMetaInDb,
} from '../lib/localStore';
import { formatTotalDuration } from '../lib/youtube';
import { PlayableTrack } from './YouTubePlayerBar';

interface LocalLibraryViewProps {
  tracks: LocalTrack[];
  rootFolderName: string;
  localPlaylists: LocalPlaylist[];
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  onTracksLoaded: (
    tracks: LocalTrack[],
    rootFolderName: string,
    fileBlobs: Map<string, Blob>
  ) => void;
  onUpdateTrackMeta: (
    trackId: string,
    patch: { title?: string; artist?: string; bpm?: number }
  ) => void;
  onDeleteTrack: (trackId: string) => void;
  onPlayTrack: (track: PlayableTrack, queue: PlayableTrack[]) => void;
  onAddToQueue: (track: PlayableTrack) => void;
  onSaveLocalPlaylist: (playlist: LocalPlaylist) => Promise<void> | void;
  onDeleteLocalPlaylist: (playlistId: string) => Promise<void> | void;
  onClearLibrary: () => void;
  onEditInStudio?: (track: LocalTrack) => void;
  onOpenStudio?: () => void;
  onNotify?: (type: 'info' | 'error', text: string) => void;
}

export function toPlayableLocal(t: LocalTrack): PlayableTrack {
  return {
    id: t.id,
    videoId: t.id,
    title: t.title,
    artist: t.artist,
    thumbnailUrl: '',
    durationSeconds: t.durationSeconds,
    durationFormatted: t.durationFormatted,
    source: 'local',
    localUrl: t.objectUrl,
  };
}

type LocalSectionTab = 'tracks' | 'playlists' | 'stats';

export const LocalLibraryView: React.FC<LocalLibraryViewProps> = ({
  tracks,
  rootFolderName,
  localPlaylists,
  currentTrack,
  isPlaying,
  onTracksLoaded,
  onUpdateTrackMeta,
  onDeleteTrack,
  onPlayTrack,
  onAddToQueue,
  onSaveLocalPlaylist,
  onDeleteLocalPlaylist,
  onClearLibrary,
  onEditInStudio,
  onOpenStudio,
  onNotify,
}) => {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  const [sectionTab, setSectionTab] = useState<LocalSectionTab>('tracks');
  const [isLoading, setIsLoading] = useState(false);
  const [isAnalyzingBpm, setIsAnalyzingBpm] = useState(false);
  const [filter, setFilter] = useState('');
  const [sortBy, setSortBy] = useState<
    'default' | 'title' | 'artist' | 'duration'
  >('default');
  const [error, setError] = useState<string | null>(null);

  // Inline track metadata editor
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');

  // Offline Playlists state
  const [newPlName, setNewPlName] = useState('');
  const [selectedLocalPlId, setSelectedLocalPlId] = useState<string | null>(null);
  const [assignPlaylistTrackId, setAssignPlaylistTrackId] = useState<string | null>(
    null
  );

  // Stats refresh trigger
  const [statsTick, setStatsTick] = useState(0);
  const stats = useMemo(() => {
    void statsTick;
    return getListeningStats();
  }, [statsTick, sectionTab]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIsLoading(true);
    setError(null);
    try {
      const { tracks: loaded, rootFolderName: folder, fileBlobs } =
        await loadLocalAudioFiles(fileList);
      if (loaded.length === 0) {
        setError(
          'No se encontraron archivos de audio (.mp3, .m4a, .flac, .wav, .ogg) en esa selección.'
        );
        return;
      }
      onTracksLoaded(loaded, folder, fileBlobs);
    } catch {
      setError('No se pudo leer la carpeta seleccionada.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnalyzeAllBpm = async () => {
    if (tracks.length === 0 || isAnalyzingBpm) return;
    setIsAnalyzingBpm(true);
    let updatedCount = 0;
    try {
      for (const tr of tracks) {
        if (tr.bpm && tr.bpm > 0) continue;
        try {
          const bpm = await detectAudioBpmFromUrl(tr.objectUrl);
          onUpdateTrackMeta(tr.id, { bpm });
          await updateLocalTrackMetaInDb(tr.id, { bpm });
          updatedCount++;
        } catch {
          // skip unreadable file
        }
      }
      onNotify?.(
        'info',
        updatedCount > 0
          ? `BPM detectado en ${updatedCount} ${updatedCount === 1 ? 'canción' : 'canciones'}.`
          : 'Todas las canciones ya tenían su BPM analizado.'
      );
    } finally {
      setIsAnalyzingBpm(false);
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.folderName.toLowerCase().includes(q)
        )
      : [...tracks];

    if (sortBy === 'title') {
      list.sort((a, b) =>
        a.title.localeCompare(b.title, 'es', { sensitivity: 'base' })
      );
    } else if (sortBy === 'artist') {
      list.sort((a, b) =>
        a.artist.localeCompare(b.artist, 'es', { sensitivity: 'base' })
      );
    } else if (sortBy === 'duration') {
      list.sort((a, b) => a.durationSeconds - b.durationSeconds);
    }
    return list;
  }, [tracks, filter, sortBy]);

  const totalSeconds = useMemo(
    () => tracks.reduce((acc, t) => acc + (t.durationSeconds || 0), 0),
    [tracks]
  );

  const totalBytes = useMemo(
    () => tracks.reduce((acc, t) => acc + (t.fileSizeBytes || 0), 0),
    [tracks]
  );

  const activeLocalPlaylist = useMemo(
    () =>
      localPlaylists.find((p) => p.id === selectedLocalPlId) ||
      localPlaylists[0] ||
      null,
    [localPlaylists, selectedLocalPlId]
  );

  const activeLocalPlaylistTracks = useMemo(() => {
    if (!activeLocalPlaylist) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return activeLocalPlaylist.trackIds
      .map((id) => byId.get(id))
      .filter((t): t is LocalTrack => Boolean(t));
  }, [activeLocalPlaylist, tracks]);

  const handlePlayAll = () => {
    if (filteredAndSorted.length === 0) return;
    const queue = filteredAndSorted.map(toPlayableLocal);
    const isPlayingLocal =
      currentTrack?.source === 'local' &&
      queue.some((q) => q.id === currentTrack.id);
    if (isPlayingLocal && currentTrack) {
      onPlayTrack(currentTrack, queue);
      return;
    }
    onPlayTrack(queue[0], queue);
  };

  const handleShuffleLocal = () => {
    if (filteredAndSorted.length === 0) return;
    const queue = filteredAndSorted.map(toPlayableLocal);
    const randomTrack = queue[Math.floor(Math.random() * queue.length)];
    onPlayTrack(randomTrack, queue);
  };

  const handleCreateLocalPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlName.trim();
    if (!trimmed) return;
    const next: LocalPlaylist = {
      id: `lpl_${Date.now()}`,
      name: trimmed,
      description: 'Playlist local sin conexión',
      trackIds: [],
      updatedAt: Date.now(),
    };
    await onSaveLocalPlaylist(next);
    setNewPlName('');
    setSelectedLocalPlId(next.id);
    onNotify?.('info', `Playlist offline «${next.name}» creada.`);
  };

  const handleToggleTrackInPlaylist = async (
    playlist: LocalPlaylist,
    trackId: string
  ) => {
    const exists = playlist.trackIds.includes(trackId);
    const updated: LocalPlaylist = {
      ...playlist,
      trackIds: exists
        ? playlist.trackIds.filter((id) => id !== trackId)
        : [...playlist.trackIds, trackId],
      updatedAt: Date.now(),
    };
    await onSaveLocalPlaylist(updated);
    onNotify?.(
      'info',
      exists
        ? `Quitada de «${playlist.name}».`
        : `Agregada a «${playlist.name}».`
    );
  };

  return (
    <div className="space-y-8">
      <input
        ref={(el) => {
          folderInputRef.current = el;
          if (el) {
            el.setAttribute('webkitdirectory', '');
            el.setAttribute('directory', '');
          }
        }}
        type="file"
        multiple
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.m4a,.flac,.wav,.ogg,.opus,.aac"
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Local Library Hero Header */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111115] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9898A6]">
            <span>Guardado offline automático en el navegador</span>
            {tracks.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{rootFolderName || 'Biblioteca local'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {tracks.length} {tracks.length === 1 ? 'pista' : 'pistas'}
                </span>
                {totalSeconds > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatTotalDuration(totalSeconds)}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatFileSize(totalBytes)}</span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight text-balance">
            Música local y Offline
          </h1>
          <p className="text-sm text-[#9898A6] max-w-2xl leading-relaxed">
            Tus canciones cargadas y beats creados en Estudio quedan guardados
            automáticamente en tu dispositivo para escucharlos o editarlos sin
            internet (0 puntos de cuota).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {tracks.length > 0 && (
            <>
              <button
                type="button"
                onClick={handlePlayAll}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                {currentTrack?.source === 'local' && isPlaying ? (
                  <>
                    <Pause className="h-4 w-4 fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    <span>Reproducir</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShuffleLocal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Shuffle className="h-4 w-4 text-[#FF5263]" />
                <span>Aleatorio</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/12 bg-[#17171D] hover:bg-white/10 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-4 w-4" />
            <span>
              {isLoading ? 'Leyendo…' : 'Elegir carpeta'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => filesInputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-white/10 hover:bg-white/6 text-sm font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Añadir archivos</span>
          </button>

          {onOpenStudio && (
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-white/10 hover:bg-white/6 text-sm font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Sliders className="h-4 w-4 text-[#FF5263]" />
              <span>Estudio</span>
            </button>
          )}
        </div>
      </section>

      {/* Section Segmented Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#111115] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setSectionTab('tracks')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'tracks'
                ? 'bg-[#FF3B4E] text-white'
                : 'text-[#9898A6] hover:text-white'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            <span className="tabular-nums">Pistas ({tracks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('playlists')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'playlists'
                ? 'bg-[#FF3B4E] text-white'
                : 'text-[#9898A6] hover:text-white'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            <span className="tabular-nums">
              Playlists offline ({localPlaylists.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('stats')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'stats'
                ? 'bg-[#FF3B4E] text-white'
                : 'text-[#9898A6] hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Tu Resumen</span>
          </button>
        </div>

        {sectionTab === 'tracks' && tracks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAnalyzeAllBpm}
              disabled={isAnalyzingBpm}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-[#111115] hover:border-[#FF3B4E]/50 text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Activity className="h-3.5 w-3.5 text-[#FF5263]" />
              <span>{isAnalyzingBpm ? 'Analizando BPM…' : 'Detectar BPM'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                revokeLocalTracks(tracks);
                onClearLibrary();
              }}
              title="Vaciar música guardada offline"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 hover:border-red-500/40 hover:bg-red-500/10 text-xs font-medium text-[#9898A6] hover:text-red-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Vaciar offline</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* ==========================================
          TAB 1: LOCAL TRACKS LIST
         ========================================== */}
      {sectionTab === 'tracks' &&
        (tracks.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-12 text-center space-y-5">
            <div className="h-14 w-14 rounded-xl bg-[#18181F] border border-white/8 flex items-center justify-center mx-auto text-[#FF5263]">
              <HardDrive className="h-7 w-7" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="text-lg font-semibold text-white">
                Ninguna canción guardada todavía
              </h2>
              <p className="text-xs text-[#8E8E9B] leading-relaxed">
                Carga una carpeta o archivos `.mp3`, `.m4a`, `.flac` o `.wav`.
                Se guardarán en este navegador para seguir disponibles aunque
                cierres la app o te quedes sin internet.
              </p>
            </div>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              <FolderOpen className="h-4 w-4" />
              <span>Seleccionar carpeta de música</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="h-3.5 w-3.5 text-[#737380] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Buscar canción, artista o carpeta…"
                  className="w-full rounded-lg bg-[#111115] border border-white/10 pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[#848491] flex items-center gap-1.5 mr-1">
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span>Orden:</span>
                </span>
                {(
                  [
                    { id: 'default', label: 'Archivo' },
                    { id: 'title', label: 'Título A–Z' },
                    { id: 'artist', label: 'Artista' },
                    { id: 'duration', label: 'Duración' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                      sortBy === opt.id
                        ? 'bg-white/12 border-white/25 text-white'
                        : 'bg-[#111115] border-white/8 text-[#B3B3BE] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] overflow-hidden">
              <div className="grid grid-cols-[44px_1fr_auto_auto] items-center gap-3 px-4 py-3 border-b border-white/[0.07] text-[11px] font-medium text-[#7E7E8B]">
                <span className="text-center">#</span>
                <span>Canción</span>
                <span className="text-right pr-2">Duración / BPM</span>
                <span className="text-right">Acciones</span>
              </div>

              {filteredAndSorted.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Music className="h-6 w-6 text-[#737380] mx-auto" />
                  <p className="text-sm text-[#9898A6]">
                    No hay archivos que coincidan con «{filter}».
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {filteredAndSorted.map((track, idx) => {
                    const isCurrent =
                      currentTrack?.source === 'local' &&
                      currentTrack?.id === track.id;
                    const queue = filteredAndSorted.map(toPlayableLocal);
                    const isEditing = editingTrackId === track.id;
                    const isAssigningPl = assignPlaylistTrackId === track.id;

                    return (
                      <div key={track.id} className="px-4 py-2.5 space-y-2">
                        <div
                          className={`w-full group flex items-center gap-3 transition-colors rounded-lg ${
                            isCurrent ? 'bg-white/[0.05]' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onPlayTrack(toPlayableLocal(track), queue)}
                            className="flex-1 min-w-0 grid grid-cols-[44px_1fr_auto] items-center gap-3 text-left"
                          >
                            <div className="flex items-center justify-center text-xs font-[var(--font-mono)] tabular-nums text-[#8E8E9B]">
                              {isCurrent && isPlaying ? (
                                <div
                                  className="flex items-end gap-0.5 h-3.5"
                                  aria-label="Reproduciendo"
                                >
                                  <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-1" />
                                  <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-2" />
                                  <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-3" />
                                </div>
                              ) : (
                                <>
                                  <span
                                    className={`group-hover:hidden ${
                                      isCurrent ? 'text-[#FF3B4E] font-semibold' : ''
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>
                                  <Play className="h-4 w-4 hidden group-hover:block text-white fill-white" />
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-9 w-9 rounded-md bg-[#191920] border border-white/6 flex items-center justify-center shrink-0">
                                <Music
                                  className={`h-4 w-4 ${
                                    isCurrent ? 'text-[#FF5263]' : 'text-[#848491]'
                                  }`}
                                />
                              </div>
                              <div className="min-w-0">
                                <p
                                  className={`text-sm font-medium truncate ${
                                    isCurrent ? 'text-[#FF5263]' : 'text-[#F4F4F6]'
                                  }`}
                                >
                                  {track.title}
                                </p>
                                <p className="text-xs text-[#8E8E9B] truncate">
                                  {track.artist} · {track.folderName}
                                </p>
                              </div>
                            </div>

                            <div className="text-right pr-2 shrink-0">
                              <span className="text-xs font-[var(--font-mono)] text-[#B3B3BE] tabular-nums block">
                                {track.durationFormatted}
                              </span>
                              {track.bpm && track.bpm > 0 && (
                                <span className="text-[10px] font-[var(--font-mono)] text-[#FF8A96] tabular-nums">
                                  {track.bpm} BPM
                                </span>
                              )}
                            </div>
                          </button>

                          {/* Row Action Buttons (non-nested) */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onAddToQueue(toPlayableLocal(track));
                                onNotify?.('info', `«${track.title}» agregada a la cola.`);
                              }}
                              title="Añadir a la cola"
                              aria-label={`Añadir ${track.title} a la cola`}
                              className="p-1.5 rounded-lg border border-white/8 bg-[#17171D] hover:bg-white/12 text-[#B3B3BE] hover:text-white transition-colors"
                            >
                              <ListPlus className="h-3.5 w-3.5" />
                            </button>

                            {localPlaylists.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAssignPlaylistTrackId((cur) =>
                                    cur === track.id ? null : track.id
                                  )
                                }
                                title="Agregar a playlist offline"
                                aria-label="Agregar a playlist offline"
                                className={`p-1.5 rounded-lg border transition-colors ${
                                  isAssigningPl
                                    ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/45 text-[#FF8A96]'
                                    : 'border-white/8 bg-[#17171D] hover:bg-white/12 text-[#B3B3BE] hover:text-white'
                                }`}
                              >
                                <ListMusic className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingTrackId(null);
                                } else {
                                  setEditingTrackId(track.id);
                                  setEditTitle(track.title);
                                  setEditArtist(track.artist);
                                }
                              }}
                              title="Editar título y artista"
                              aria-label={`Editar metadatos de ${track.title}`}
                              className="p-1.5 rounded-lg border border-white/8 bg-[#17171D] hover:bg-white/12 text-[#B3B3BE] hover:text-white transition-colors"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>

                            {onEditInStudio && (
                              <button
                                type="button"
                                onClick={() => onEditInStudio(track)}
                                title={`Editar «${track.title}» en Estudio`}
                                aria-label={`Editar ${track.title} en Estudio`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/8 bg-[#17171D] hover:bg-[#FF3B4E] hover:border-[#FF3B4E] text-[11px] font-medium text-[#B3B3BE] hover:text-white transition-colors whitespace-nowrap shrink-0"
                              >
                                <Sliders className="h-3 w-3" />
                                <span className="hidden sm:inline">Estudio</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onDeleteTrack(track.id)}
                              title="Eliminar de música local"
                              aria-label={`Eliminar ${track.title}`}
                              className="p-1.5 rounded-lg text-[#7E7E8B] hover:text-red-300 hover:bg-red-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Metadata Edit Row */}
                        {isEditing && (
                          <div className="pl-12 pr-2 py-2 flex flex-wrap items-center gap-2 bg-[#09090B] rounded-xl border border-white/[0.07]">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              placeholder="Título"
                              aria-label="Editar título"
                              className="flex-1 min-w-[140px] rounded-lg bg-[#111115] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3B4E]"
                            />
                            <input
                              type="text"
                              value={editArtist}
                              onChange={(e) => setEditArtist(e.target.value)}
                              placeholder="Artista"
                              aria-label="Editar artista"
                              className="flex-1 min-w-[140px] rounded-lg bg-[#111115] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3B4E]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const t = editTitle.trim() || track.title;
                                const a = editArtist.trim() || track.artist;
                                onUpdateTrackMeta(track.id, { title: t, artist: a });
                                updateLocalTrackMetaInDb(track.id, { title: t, artist: a });
                                setEditingTrackId(null);
                                onNotify?.('info', 'Nombre y artista actualizados.');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF3B4E] text-xs font-semibold text-white"
                            >
                              <Check className="h-3 w-3" />
                              <span>Guardar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTrackId(null)}
                              className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        {/* Quick Offline Playlist Assign Row */}
                        {isAssigningPl && localPlaylists.length > 0 && (
                          <div className="pl-12 pr-2 py-2 flex flex-wrap items-center gap-2 bg-[#09090B] rounded-xl border border-white/[0.07] text-xs">
                            <span className="text-[#8E8E9B]">
                              Playlists offline:
                            </span>
                            {localPlaylists.map((pl) => {
                              const included = pl.trackIds.includes(track.id);
                              return (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => handleToggleTrackInPlaylist(pl, track.id)}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                                    included
                                      ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/50 text-[#FF8A96]'
                                      : 'bg-[#111115] border-white/10 text-[#B3B3BE] hover:text-white'
                                  }`}
                                >
                                  {included ? '✓ ' : '+ '}
                                  {pl.name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}

      {/* ==========================================
          TAB 2: OFFLINE PLAYLISTS
         ========================================== */}
      {sectionTab === 'playlists' && (
        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5">
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 space-y-4">
            <form onSubmit={handleCreateLocalPlaylist} className="space-y-2">
              <label className="block text-xs font-semibold text-white">
                Crear playlist offline
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPlName}
                  onChange={(e) => setNewPlName(e.target.value)}
                  placeholder="Ej. Entrenamiento, Beats…"
                  className="flex-1 min-w-0 rounded-lg bg-[#09090B] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E]"
                />
                <button
                  type="submit"
                  disabled={!newPlName.trim()}
                  className="px-3 py-2 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white disabled:opacity-50 shrink-0"
                >
                  Crear
                </button>
              </div>
            </form>

            <div className="space-y-1.5">
              {localPlaylists.length === 0 ? (
                <p className="text-xs text-[#8E8E9B] py-4 text-center">
                  Crea tu primera lista combinando tus canciones locales y beats
                  creados en Estudio.
                </p>
              ) : (
                localPlaylists.map((pl) => {
                  const active = activeLocalPlaylist?.id === pl.id;
                  return (
                    <div
                      key={pl.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-white'
                          : 'bg-[#09090B] border-white/[0.06] text-[#B3B3BE] hover:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedLocalPlId(pl.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p className="text-xs font-semibold truncate">{pl.name}</p>
                        <p className="text-[11px] text-[#8E8E9B] tabular-nums">
                          {pl.trackIds.length} canciones
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLocalPlaylist(pl.id)}
                        title="Eliminar playlist offline"
                        className="p-1.5 rounded-md text-[#7E7E8B] hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4">
            {!activeLocalPlaylist ? (
              <div className="py-12 text-center space-y-2">
                <ListMusic className="h-7 w-7 text-[#636370] mx-auto" />
                <p className="text-sm font-medium text-white">
                  Selecciona o crea una playlist offline
                </p>
                <p className="text-xs text-[#8E8E9B]">
                  Luego puedes añadir canciones desde la pestaña «Pistas».
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      {activeLocalPlaylist.name}
                    </h2>
                    <p className="text-xs text-[#8E8E9B] tabular-nums">
                      {activeLocalPlaylistTracks.length} pistas disponibles sin conexión
                    </p>
                  </div>
                  {activeLocalPlaylistTracks.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const q = activeLocalPlaylistTracks.map(toPlayableLocal);
                          onPlayTrack(q[0], q);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Reproducir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const q = activeLocalPlaylistTracks.map(toPlayableLocal);
                          onPlayTrack(q[Math.floor(Math.random() * q.length)], q);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
                      >
                        <Shuffle className="h-3.5 w-3.5 text-[#FF5263]" />
                        <span>Aleatorio</span>
                      </button>
                    </div>
                  )}
                </div>

                {activeLocalPlaylistTracks.length === 0 ? (
                  <p className="text-xs text-[#8E8E9B] py-8 text-center">
                    Esta playlist está vacía. Usa el ícono{' '}
                    <ListMusic className="h-3.5 w-3.5 inline mx-0.5" /> en la
                    pestaña «Pistas» para añadirle canciones locales.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {activeLocalPlaylistTracks.map((tr, i) => (
                      <div
                        key={tr.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onPlayTrack(
                              toPlayableLocal(tr),
                              activeLocalPlaylistTracks.map(toPlayableLocal)
                            )
                          }
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <span className="w-6 text-xs font-[var(--font-mono)] tabular-nums text-[#8E8E9B]">
                            {i + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white truncate">
                              {tr.title}
                            </p>
                            <p className="text-xs text-[#8E8E9B] truncate">
                              {tr.artist} · {tr.durationFormatted}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleTrackInPlaylist(activeLocalPlaylist, tr.id)
                          }
                          title="Quitar de esta playlist"
                          className="p-1.5 rounded-lg text-[#8E8E9B] hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* ==========================================
          TAB 3: PRIVATE LOCAL LISTENING STATS
         ========================================== */}
      {sectionTab === 'stats' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">
                Tu Resumen Musical (100% en tu dispositivo)
              </h2>
              <p className="text-xs text-[#8E8E9B]">
                Estadísticas privadas locales de lo que escuchas y creas en
                Estudio, sin enviar datos ni gastar cuota.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetListeningStats();
                setStatsTick((t) => t + 1);
                onNotify?.('info', 'Estadísticas locales reiniciadas.');
              }}
              className="px-3 py-1.5 rounded-lg border border-white/10 hover:border-red-500/40 text-xs text-[#9898A6] hover:text-red-300"
            >
              Reiniciar estadísticas
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-1">
              <p className="text-xs text-[#8E8E9B]">Reproducciones registradas</p>
              <p className="text-3xl font-bold text-white font-[var(--font-mono)] tabular-nums">
                {stats.totalPlays}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-1">
              <p className="text-xs text-[#8E8E9B]">Tiempo escuchado</p>
              <p className="text-3xl font-bold text-white font-[var(--font-mono)] tabular-nums">
                {Math.floor(stats.totalListenSeconds / 60)} min
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-1">
              <p className="text-xs text-[#8E8E9B]">Creaciones en Estudio</p>
              <p className="text-3xl font-bold text-[#FF5263] font-[var(--font-mono)] tabular-nums">
                {stats.studioCreations}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Canciones más escuchadas
              </h3>
              {stats.topTracks.length === 0 ? (
                <p className="text-xs text-[#8E8E9B] py-6 text-center">
                  Reproduce algunas canciones para ver tu ranking personal aquí.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.05]">
                  {stats.topTracks.map((t, i) => (
                    <div
                      key={t.key}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 text-xs font-[var(--font-mono)] tabular-nums text-[#FF5263] font-semibold">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {t.title}
                          </p>
                          <p className="text-[11px] text-[#8E8E9B] truncate">
                            {t.artist}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-[var(--font-mono)] tabular-nums text-[#D4D4DC] shrink-0">
                        {t.plays} {t.plays === 1 ? 'vez' : 'veces'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Artistas más escuchados
              </h3>
              {stats.topArtists.length === 0 ? (
                <p className="text-xs text-[#8E8E9B] py-6 text-center">
                  Aún no hay suficientes artistas registrados.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.05]">
                  {stats.topArtists.map((a, i) => (
                    <div
                      key={a.artist}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 text-xs font-[var(--font-mono)] tabular-nums text-[#FF5263] font-semibold">
                          {i + 1}
                        </span>
                        <p className="text-xs font-medium text-white truncate">
                          {a.artist}
                        </p>
                      </div>
                      <span className="text-xs font-[var(--font-mono)] tabular-nums text-[#D4D4DC] shrink-0">
                        {a.plays} {a.plays === 1 ? 'reprod.' : 'reprod.'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
