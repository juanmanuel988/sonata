import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  HardDrive,
  Languages,
  Music2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  buildLyricsRecordFromText,
  deleteSavedLyrics,
  extractLyricsSearchMetadata,
  fetchLyricsForTrack,
  listAllSavedLyrics,
  LyricsRecord,
  SavedLyricsEntry,
  saveLyricsOffline,
  searchLyricsManual,
  serializeRecordToLrc,
} from '../lib/lyrics';
import {
  TargetTranslationLang,
  TranslatedLyricsData,
  translateLyricsRecord,
  TRANSLATION_LANGUAGES,
} from '../lib/lyricsTranslator';
import { formatSeconds } from '../lib/youtube';
import type { PlayableTrack } from './YouTubePlayerBar';

interface LyricsDrawerProps {
  open: boolean;
  track: PlayableTrack | null;
  currentTime: number;
  isPlaying: boolean;
  onSeek: (seconds: number) => void;
  onOpenTvMode?: () => void;
  onClose: () => void;
}

export const LyricsDrawer: React.FC<LyricsDrawerProps> = ({
  open,
  track,
  currentTime,
  isPlaying,
  onSeek,
  onOpenTvMode,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<LyricsRecord | null>(
    null
  );
  const [alternatives, setAlternatives] = useState<LyricsRecord[]>([]);
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [showManualSearch, setShowManualSearch] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [isManualSearching, setIsManualSearching] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);
  const forceRefreshNextRef = useRef(false);

  // Offline saving & custom editor state
  const [isSavedOffline, setIsSavedOffline] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editorText, setEditorText] = useState('');
  const [showSavedList, setShowSavedList] = useState(false);
  const [savedEntries, setSavedEntries] = useState<SavedLyricsEntry[]>([]);
  const [savedFilter, setSavedFilter] = useState('');
  const [previewSavedEntry, setPreviewSavedEntry] =
    useState<SavedLyricsEntry | null>(null);

  // Optional translation state (never runs automatically unless user clicks Traducir)
  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [targetLang, setTargetLang] = useState<TargetTranslationLang>(() => {
    try {
      const saved = window.localStorage.getItem('sonata_lyrics_target_lang_v1');
      if (
        saved === 'es' ||
        saved === 'en' ||
        saved === 'pt' ||
        saved === 'fr' ||
        saved === 'it' ||
        saved === 'de'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'es';
  });
  const [translationDisplayMode, setTranslationDisplayMode] = useState<
    'original' | 'bilingual' | 'translated'
  >('original');
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);

  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastTrackKeyRef = useRef<string | null>(null);

  const refreshSavedList = useCallback(async () => {
    const items = await listAllSavedLyrics();
    setSavedEntries(items);
  }, []);

  useEffect(() => {
    if (open) {
      refreshSavedList();
    }
  }, [open, refreshSavedList]);

  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  // Close on Escape key (takes priority over theater mode Escape listener)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  const trackKey = track ? track.videoId || track.id : null;

  // Fetch lyrics automatically when drawer is open or active track changes
  useEffect(() => {
    if (!open || !track || !trackKey) return;

    const trackChanged = lastTrackKeyRef.current !== trackKey;
    lastTrackKeyRef.current = trackKey;

    if (trackChanged) {
      const cleaned = extractLyricsSearchMetadata(track.title, track.artist);
      setManualQuery(cleaned.combined);
      setShowAlternatives(false);
      setShowEditor(false);
      setShowSavedList(false);
      setPreviewSavedEntry(null);
      setTranslatorOpen(false);
      setTranslationDisplayMode('original');
      setTranslationError(null);
      translateAbortRef.current?.abort();
      setAutoFollow(true);
      lineRefs.current = [];
    }

    const forceRefresh = forceRefreshNextRef.current;
    forceRefreshNextRef.current = false;

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchLyricsForTrack({
      cacheKey: trackKey,
      title: track.title,
      artist: track.artist,
      durationSeconds: track.durationSeconds,
      signal: controller.signal,
      forceRefresh,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setSelectedRecord(res.primary);
        setAlternatives(res.alternatives);
        setIsSavedOffline(Boolean(res.primary));
        setIsPinned(Boolean(res.isPinned));
        setShowManualSearch(!res.primary);
        refreshSavedList();
      })
      .catch((err: unknown) => {
        if ((err as Error)?.name === 'AbortError') return;
        setSelectedRecord(null);
        setAlternatives([]);
        setIsSavedOffline(false);
        setIsPinned(false);
        setShowManualSearch(true);
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo consultar la letra en este momento.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    open,
    trackKey,
    track?.title,
    track?.artist,
    track?.durationSeconds,
    reloadNonce,
    refreshSavedList,
  ]);

  const displayedRecord = previewSavedEntry
    ? previewSavedEntry.record
    : selectedRecord;

  const activeLineIndex = useMemo(() => {
    if (previewSavedEntry || !displayedRecord || !displayedRecord.hasSynced) {
      return -1;
    }
    const lines = displayedRecord.syncedLyrics;
    let active = -1;
    const lookaheadTime = currentTime + 0.25;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeSeconds <= lookaheadTime) {
        active = i;
      } else {
        break;
      }
    }
    return active;
  }, [previewSavedEntry, displayedRecord, currentTime]);

  // Smoothly scroll active line into view when autoFollow is active
  useEffect(() => {
    if (!open || !autoFollow || activeLineIndex < 0) return;
    const el = lineRefs.current[activeLineIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [open, autoFollow, activeLineIndex]);

  const filteredSavedEntries = useMemo(() => {
    const q = savedFilter.trim().toLowerCase();
    if (!q) return savedEntries;
    return savedEntries.filter(
      (e) =>
        e.trackTitle.toLowerCase().includes(q) ||
        e.trackArtist.toLowerCase().includes(q) ||
        e.record.trackName.toLowerCase().includes(q)
    );
  }, [savedEntries, savedFilter]);

  const activeTranslation: TranslatedLyricsData | null =
    displayedRecord?.translations?.[targetLang] ?? null;

  useEffect(() => {
    return () => {
      translateAbortRef.current?.abort();
    };
  }, []);

  if (!open || !track) return null;

  const persistTranslatedRecord = async (
    baseRecord: LyricsRecord,
    translated: TranslatedLyricsData
  ): Promise<LyricsRecord> => {
    const updatedRecord: LyricsRecord = {
      ...baseRecord,
      translations: {
        ...(baseRecord.translations || {}),
        [translated.targetLang]: translated,
      },
    };

    if (previewSavedEntry) {
      const updatedEntry = await saveLyricsOffline({
        storageKey: previewSavedEntry.storageKey,
        trackTitle: previewSavedEntry.trackTitle,
        trackArtist: previewSavedEntry.trackArtist,
        record: updatedRecord,
        pinned: previewSavedEntry.pinned,
      });
      setPreviewSavedEntry(updatedEntry);
      await refreshSavedList();
    } else {
      setSelectedRecord(updatedRecord);
      setAlternatives((prev) =>
        prev.map((alt) =>
          (alt.id !== undefined &&
            baseRecord.id !== undefined &&
            alt.id === baseRecord.id) ||
          alt === baseRecord
            ? updatedRecord
            : alt
        )
      );
      if (trackKey) {
        await saveLyricsOffline({
          storageKey: trackKey,
          trackTitle: track.title,
          trackArtist: track.artist,
          record: updatedRecord,
          pinned: isPinned,
        });
        setIsSavedOffline(true);
        await refreshSavedList();
      }
    }

    return updatedRecord;
  };

  const runTranslate = async (
    langToUse: TargetTranslationLang,
    forceRetranslate = false
  ) => {
    if (!displayedRecord || displayedRecord.instrumental) return;
    setTranslationError(null);
    setTranslatorOpen(true);

    const existing = displayedRecord.translations?.[langToUse];
    if (existing && !forceRetranslate) {
      setTranslationDisplayMode((prev) =>
        prev === 'original' ? 'bilingual' : prev
      );
      return;
    }

    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;
    setIsTranslating(true);

    try {
      const translated = await translateLyricsRecord({
        record: displayedRecord,
        targetLang: langToUse,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      await persistTranslatedRecord(displayedRecord, translated);
      setTranslationDisplayMode((prev) =>
        prev === 'original' ? 'bilingual' : prev
      );
    } catch (err: unknown) {
      if ((err as Error)?.name === 'AbortError') return;
      setTranslationError(
        err instanceof Error
          ? err.message
          : 'No se pudo traducir la letra en este momento.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsTranslating(false);
      }
    }
  };

  const handleToggleTranslator = () => {
    if (translatorOpen) {
      translateAbortRef.current?.abort();
      setIsTranslating(false);
      setTranslatorOpen(false);
      setTranslationDisplayMode('original');
      setTranslationError(null);
      return;
    }
    void runTranslate(targetLang, false);
  };

  const handleTargetLangChange = (nextLang: TargetTranslationLang) => {
    setTargetLang(nextLang);
    try {
      window.localStorage.setItem('sonata_lyrics_target_lang_v1', nextLang);
    } catch {
      // ignore
    }
    void runTranslate(nextLang, false);
  };

  const handleManualSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    setIsManualSearching(true);
    setError(null);
    setPreviewSavedEntry(null);
    try {
      const results = await searchLyricsManual(
        manualQuery,
        track.durationSeconds
      );
      setAlternatives(results);
      if (results.length > 0) {
        setSelectedRecord(results[0]);
        setShowAlternatives(results.length > 1);
        setAutoFollow(true);
        if (trackKey) {
          await saveLyricsOffline({
            storageKey: trackKey,
            trackTitle: track.title,
            trackArtist: track.artist,
            record: results[0],
            pinned: isPinned,
          });
          setIsSavedOffline(true);
          refreshSavedList();
        }
      } else {
        setSelectedRecord(null);
        setShowAlternatives(false);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error al buscar manualmente en LRCLIB.'
      );
    } finally {
      setIsManualSearching(false);
    }
  };

  const handleSavePinnedOffline = async () => {
    if (!selectedRecord || !trackKey) return;
    if (isPinned) {
      // Unpin (still remove from pinned or delete completely)
      await deleteSavedLyrics(trackKey);
      setIsPinned(false);
      setIsSavedOffline(false);
      setStatusNotice('Letra eliminada de guardadas offline.');
      await refreshSavedList();
      return;
    }

    await saveLyricsOffline({
      storageKey: trackKey,
      trackTitle: track.title,
      trackArtist: track.artist,
      record: selectedRecord,
      pinned: true,
    });
    setIsSavedOffline(true);
    setIsPinned(true);
    setStatusNotice('Letra guardada en tu dispositivo para usar sin internet.');
    await refreshSavedList();
  };

  const handleOpenCustomEditor = () => {
    if (showEditor) {
      setShowEditor(false);
      return;
    }
    setShowSavedList(false);
    setPreviewSavedEntry(null);
    setEditorText(selectedRecord ? serializeRecordToLrc(selectedRecord) : '');
    setShowEditor(true);
  };

  const handleSaveCustomLyrics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackKey || !editorText.trim()) return;
    const customRec = buildLyricsRecordFromText({
      title: track.title,
      artist: track.artist,
      rawText: editorText,
    });
    await saveLyricsOffline({
      storageKey: trackKey,
      trackTitle: track.title,
      trackArtist: track.artist,
      record: customRec,
      pinned: true,
    });
    setSelectedRecord(customRec);
    setIsSavedOffline(true);
    setIsPinned(true);
    setError(null);
    setShowEditor(false);
    setStatusNotice(
      customRec.hasSynced
        ? 'Letra sincronizada guardada offline.'
        : 'Letra personalizada guardada offline.'
    );
    await refreshSavedList();
  };

  const handleDownloadLyricsFile = (
    recordToDownload: LyricsRecord | null,
    titleFallback: string
  ) => {
    if (!recordToDownload) return;
    const content = serializeRecordToLrc(recordToDownload);
    if (!content) return;
    const isSynced = recordToDownload.hasSynced;
    const ext = isSynced ? 'lrc' : 'txt';
    const safeName =
      (recordToDownload.trackName || titleFallback)
        .replace(/[\\/:*?"<>|]/g, '')
        .trim() || 'letra';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatusNotice(`Archivo «${safeName}.${ext}» descargado.`);
  };

  const handleSelectLine = (seconds: number) => {
    setAutoFollow(true);
    onSeek(seconds);
  };

  const isLocalTrack = track.source === 'local';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl bg-[#101014] border-l border-white/10 h-full flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Letra de la canción"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3.5 min-w-0">
            {isLocalTrack ? (
              <div className="h-12 w-12 rounded-xl bg-[#1A1A22] border border-white/10 flex items-center justify-center shrink-0">
                <HardDrive className="h-5 w-5 text-[#FF5263]" />
              </div>
            ) : (
              <div className="h-12 w-12 rounded-xl overflow-hidden bg-[#1A1A22] border border-white/10 shrink-0">
                <img
                  src={
                    track.thumbnailUrl ||
                    '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg'
                  }
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white truncate">
                  {previewSavedEntry
                    ? previewSavedEntry.trackTitle
                    : track.title}
                </h2>
              </div>
              <p className="text-xs text-[#9494A3] truncate mt-0.5">
                {previewSavedEntry
                  ? previewSavedEntry.trackArtist
                  : track.artist}
                {displayedRecord && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={
                        displayedRecord.hasSynced
                          ? 'text-[#34D399]'
                          : 'text-[#A0A0AE]'
                      }
                    >
                      {displayedRecord.instrumental
                        ? 'Instrumental'
                        : displayedRecord.hasSynced
                        ? 'Sincronizada'
                        : 'Solo texto'}
                    </span>
                  </>
                )}
                {(isSavedOffline || previewSavedEntry) && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#FF8A96]">
                      {isPinned || previewSavedEntry?.pinned
                        ? 'Guardada offline'
                        : 'En caché offline'}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenTvMode && (
              <button
                type="button"
                onClick={onOpenTvMode}
                title="Abrir en Modo TV (pantalla completa)"
                aria-label="Abrir letra en modo TV"
                className="inline-flex items-center gap-1.5 rounded-lg p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium text-[#B8B8C6] hover:bg-white/6 hover:text-white border border-white/10 whitespace-nowrap transition-colors"
              >
                <Tv className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">TV</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowSavedList((v) => !v);
                setShowEditor(false);
                if (showSavedList) setPreviewSavedEntry(null);
              }}
              title="Ver letras guardadas sin conexión"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                showSavedList
                  ? 'bg-[#FF3B4E]/15 text-[#FF5263] border border-[#FF3B4E]/30'
                  : 'text-[#B8B8C6] hover:bg-white/6 hover:text-white border border-white/10'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="font-[var(--font-mono)] tabular-nums">
                {savedEntries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSavedList(false);
                setPreviewSavedEntry(null);
                setShowManualSearch((prev) => !prev);
              }}
              title="Corregir título o buscar otra versión"
              aria-label="Buscar otra letra"
              aria-expanded={showManualSearch}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                showManualSearch
                  ? 'bg-[#FF3B4E]/15 text-[#FF5263] border border-[#FF3B4E]/30'
                  : 'text-[#B8B8C6] hover:bg-white/6 hover:text-white border border-white/10'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Buscar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel de letra"
              className="rounded-lg p-2 text-[#9898A6] hover:bg-white/6 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Save / Edit / Download Quick Action Strip */}
        <div className="px-6 py-2.5 border-b border-white/[0.07] bg-[#0D0D12] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedRecord && !previewSavedEntry && (
              <button
                type="button"
                onClick={handleSavePinnedOffline}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors border ${
                  isPinned
                    ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/35 text-[#FF8A96] hover:bg-[#FF3B4E]/25'
                    : 'bg-white/[0.05] border-white/10 text-white hover:bg-white/10'
                }`}
              >
                {isPinned ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5 text-[#FF5263]" />
                    <span>Guardada</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3.5 w-3.5 text-[#FF5263]" />
                    <span>Guardar offline</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenCustomEditor}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors border ${
                showEditor
                  ? 'bg-white/12 border-white/25 text-white'
                  : 'bg-white/[0.03] border-white/10 text-[#B8B8C6] hover:text-white hover:bg-white/8'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{selectedRecord ? 'Editar letra' : 'Escribir letra'}</span>
            </button>

            {displayedRecord && !displayedRecord.instrumental && (
              <button
                type="button"
                onClick={handleToggleTranslator}
                aria-pressed={translatorOpen}
                title="Traducir letra a otro idioma (opcional)"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors border ${
                  translatorOpen
                    ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/40 text-[#FF8A96]'
                    : 'bg-white/[0.03] border-white/10 text-[#B8B8C6] hover:text-white hover:bg-white/8'
                }`}
              >
                <Languages className="h-3.5 w-3.5" />
                <span>Traducir</span>
              </button>
            )}

            {displayedRecord && !displayedRecord.instrumental && (
              <button
                type="button"
                onClick={() =>
                  handleDownloadLyricsFile(
                    displayedRecord,
                    previewSavedEntry?.trackTitle || track.title
                  )
                }
                title="Descargar letra como archivo .lrc o .txt"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors border border-white/10 bg-white/[0.03] text-[#B8B8C6] hover:text-white hover:bg-white/8"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {displayedRecord.hasSynced ? 'Descargar .LRC' : 'Descargar .TXT'}
                </span>
              </button>
            )}
          </div>

          {!previewSavedEntry && (
            <button
              type="button"
              onClick={() => {
                forceRefreshNextRef.current = true;
                setReloadNonce((n) => n + 1);
              }}
              disabled={loading}
              title="Buscar actualización en LRCLIB"
              className="inline-flex items-center gap-1 text-[11px] text-[#8A8A98] hover:text-white transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Actualizar</span>
            </button>
          )}
        </div>

        {statusNotice && (
          <div className="px-6 py-2 bg-emerald-500/10 border-b border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Saved Lyrics Offline Browser View */}
        {showSavedList ? (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Letras guardadas en este dispositivo ({savedEntries.length})
                </h3>
                <p className="text-xs text-[#8E8E9B]">
                  Disponibles al instante aunque no tengas conexión a internet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSavedList(false);
                  setPreviewSavedEntry(null);
                }}
                className="text-xs font-medium text-[#FF5263] hover:underline whitespace-nowrap shrink-0"
              >
                Volver a la canción actual
              </button>
            </div>

            {savedEntries.length > 0 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#787886]" />
                <input
                  type="text"
                  value={savedFilter}
                  onChange={(e) => setSavedFilter(e.target.value)}
                  placeholder="Filtrar letras guardadas…"
                  className="w-full rounded-xl bg-[#131319] border border-white/12 pl-9 pr-3 py-2 text-xs text-white placeholder-[#686875] focus:outline-none focus:border-[#FF3B4E]"
                />
              </div>
            )}

            {filteredSavedEntries.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-8 text-center space-y-2">
                <Bookmark className="h-6 w-6 text-[#6E6E7C] mx-auto" />
                <p className="text-sm font-medium text-white">
                  {savedEntries.length === 0
                    ? 'Aún no hay letras guardadas'
                    : 'Sin coincidencias en letras guardadas'}
                </p>
                <p className="text-xs text-[#8E8E9B]">
                  Cada letra que consultes o guardes aparecerá aquí para usarse
                  offline.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSavedEntries.map((entry) => (
                  <div
                    key={entry.storageKey}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#14141B] px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewSavedEntry(entry);
                        setShowSavedList(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-sm font-medium text-white truncate">
                        {entry.trackTitle}
                      </p>
                      <p className="text-xs text-[#8E8E9B] truncate">
                        {entry.trackArtist}
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          {entry.record.hasSynced ? 'Sincronizada' : 'Solo texto'}
                        </span>
                        {entry.pinned && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[#FF8A96]">Fijada</span>
                          </>
                        )}
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadLyricsFile(entry.record, entry.trackTitle)
                        }
                        title="Descargar archivo"
                        className="p-1.5 rounded-lg text-[#9898A6] hover:text-white hover:bg-white/8 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSavedLyrics(entry.storageKey);
                          if (entry.storageKey === trackKey) {
                            setIsPinned(false);
                            setIsSavedOffline(false);
                          }
                          await refreshSavedList();
                        }}
                        title="Eliminar de memoria offline"
                        className="p-1.5 rounded-lg text-[#9898A6] hover:text-red-300 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : showEditor ? (
          /* Custom Lyrics / LRC Editor */
          <form
            onSubmit={handleSaveCustomLyrics}
            className="flex-1 flex flex-col p-6 gap-4 overflow-y-auto"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">
                Escribir o editar letra para «{track.title}»
              </h3>
              <p className="text-xs text-[#8E8E9B] leading-relaxed">
                Pega texto normal o líneas con tiempo estilo{' '}
                <span className="font-[var(--font-mono)] text-[#D4D4DC]">
                  [00:15.20] Verso aquí
                </span>{' '}
                para activar karaoke sincronizado. Se guardará en este
                dispositivo.
              </p>
            </div>

            <textarea
              value={editorText}
              onChange={(e) => setEditorText(e.target.value)}
              placeholder={`[00:12.00] Primera línea...\n[00:16.50] Segunda línea...\n\nO simplemente escribe la letra en texto plano.`}
              className="flex-1 min-h-[260px] w-full rounded-xl bg-[#09090B] border border-white/12 p-4 text-sm text-white placeholder-[#5B5B68] font-[var(--font-mono)] leading-relaxed focus:outline-none focus:border-[#FF3B4E] resize-none"
            />

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="px-4 py-2 rounded-xl border border-white/10 text-xs font-medium text-[#B8B8C6] hover:text-white hover:bg-white/6 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!editorText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] disabled:opacity-50 text-xs font-semibold text-white transition-colors"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                <span>Guardar letra offline</span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {previewSavedEntry && (
              <div className="px-6 py-2.5 border-b border-white/[0.07] bg-[#15151C] flex items-center justify-between gap-3 text-xs">
                <span className="text-[#B8B8C6] truncate">
                  Viendo letra guardada:{' '}
                  <strong className="text-white">
                    {previewSavedEntry.trackTitle}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewSavedEntry(null)}
                  className="text-[#FF5263] hover:underline whitespace-nowrap shrink-0"
                >
                  Volver a pista actual
                </button>
              </div>
            )}

            {/* Manual search & version picker */}
            {!previewSavedEntry &&
              (showManualSearch || alternatives.length > 1) && (
                <div className="px-6 py-3.5 border-b border-white/[0.07] bg-[#0B0B0F] space-y-2.5">
                  {showManualSearch && (
                    <form
                      onSubmit={handleManualSearchSubmit}
                      className="flex gap-2"
                    >
                      <div className="relative flex-1 min-w-0">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#787886]" />
                        <input
                          type="text"
                          value={manualQuery}
                          onChange={(e) => setManualQuery(e.target.value)}
                          placeholder="Título y artista (ej. Bohemian Rhapsody Queen)"
                          className="w-full rounded-xl bg-[#131319] border border-white/12 pl-9 pr-3 py-2 text-sm text-white placeholder-[#686875] focus:outline-none focus:border-[#FF3B4E]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={isManualSearching || !manualQuery.trim()}
                        className="rounded-xl bg-[#FF3B4E] hover:bg-[#E0293C] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
                      >
                        {isManualSearching ? 'Buscando...' : 'Buscar'}
                      </button>
                    </form>
                  )}

                  {alternatives.length > 1 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowAlternatives((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs text-[#9E9EAB] hover:text-white transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#FF5263]" />
                        <span>
                          {alternatives.length} versiones encontradas
                          {selectedRecord
                            ? ` · Viendo «${selectedRecord.trackName}»`
                            : ''}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            showAlternatives ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {showAlternatives && (
                        <div className="mt-2 max-h-40 overflow-y-auto space-y-1 pr-1">
                          {alternatives.map((alt, idx) => {
                            const isActive =
                              selectedRecord?.id !== undefined &&
                              alt.id !== undefined
                                ? selectedRecord.id === alt.id
                                : selectedRecord === alt;
                            return (
                              <button
                                key={alt.id ?? `${alt.trackName}-${idx}`}
                                type="button"
                                onClick={async () => {
                                  setSelectedRecord(alt);
                                  setShowAlternatives(false);
                                  setAutoFollow(true);
                                  if (trackKey) {
                                    await saveLyricsOffline({
                                      storageKey: trackKey,
                                      trackTitle: track.title,
                                      trackArtist: track.artist,
                                      record: alt,
                                      pinned: isPinned,
                                    });
                                    setIsSavedOffline(true);
                                    refreshSavedList();
                                  }
                                }}
                                className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                                  isActive
                                    ? 'bg-[#FF3B4E]/15 text-white border border-[#FF3B4E]/35'
                                    : 'bg-[#14141B] text-[#B8B8C6] hover:bg-white/6 hover:text-white border border-white/[0.06]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="font-medium truncate">
                                    {alt.trackName} — {alt.artistName}
                                  </p>
                                  <p className="text-[11px] text-[#7E7E8C] truncate">
                                    {alt.hasSynced
                                      ? 'Letra sincronizada'
                                      : alt.instrumental
                                      ? 'Instrumental'
                                      : 'Solo texto'}
                                    {alt.albumName ? ` · ${alt.albumName}` : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {alt.duration ? (
                                    <span className="font-[var(--font-mono)] tabular-nums text-[11px] text-[#8E8E9B]">
                                      {formatSeconds(alt.duration)}
                                    </span>
                                  ) : null}
                                  {isActive && (
                                    <Check className="h-3.5 w-3.5 text-[#FF5263]" />
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            {/* Optional Translation Toolbar */}
            {translatorOpen &&
              displayedRecord &&
              !displayedRecord.instrumental && (
                <div className="px-6 py-2.5 border-b border-white/[0.07] bg-[#121218] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-[11px] text-[#9898A6] flex items-center gap-1.5">
                        <span>Idioma:</span>
                        <select
                          value={targetLang}
                          onChange={(e) =>
                            handleTargetLangChange(
                              e.target.value as TargetTranslationLang
                            )
                          }
                          disabled={isTranslating}
                          className="rounded-lg bg-[#09090B] border border-white/15 px-2 py-1 text-xs text-white focus:outline-none focus:border-[#FF3B4E]"
                        >
                          {TRANSLATION_LANGUAGES.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {lang.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="inline-flex items-center p-0.5 rounded-lg bg-[#09090B] border border-white/10">
                        {(
                          [
                            { id: 'original', label: 'Original' },
                            { id: 'bilingual', label: 'Bilingüe' },
                            { id: 'translated', label: 'Traducción' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTranslationDisplayMode(opt.id)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                              translationDisplayMode === opt.id
                                ? 'bg-[#FF3B4E] text-white'
                                : 'text-[#9898A6] hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-[#8E8E9B]">
                      {isTranslating ? (
                        <span className="text-[#FF8A96]">Traduciendo…</span>
                      ) : activeTranslation ? (
                        <span>
                          {activeTranslation.engine === 'browser'
                            ? 'Traductor local'
                            : 'Traductor web'}{' '}
                          · Guardada offline
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={handleToggleTranslator}
                        className="text-[#B8B8C6] hover:text-white transition-colors whitespace-nowrap"
                      >
                        Ocultar
                      </button>
                    </div>
                  </div>

                  {translationError && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-red-300">
                      <span>{translationError}</span>
                      <button
                        type="button"
                        onClick={() => void runTranslate(targetLang, true)}
                        className="font-semibold text-white hover:underline shrink-0"
                      >
                        Reintentar
                      </button>
                    </div>
                  )}
                </div>
              )}

            {/* Synced controls toolbar */}
            {!previewSavedEntry && displayedRecord?.hasSynced && (
              <div className="flex items-center justify-between px-6 py-2.5 border-b border-white/[0.06] bg-[#0D0D12]">
                <p className="text-[11px] text-[#8A8A98]">
                  Toca cualquier verso para saltar a ese momento
                </p>
                <button
                  type="button"
                  onClick={() => setAutoFollow((prev) => !prev)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    autoFollow
                      ? 'bg-white/10 text-white'
                      : 'bg-[#FF3B4E]/15 text-[#FF5263] hover:bg-[#FF3B4E]/25'
                  }`}
                >
                  {autoFollow ? 'Seguimiento activo' : 'Volver a la línea actual'}
                </button>
              </div>
            )}

            {/* Lyrics Body */}
            <div
              ref={scrollContainerRef}
              onWheel={() => {
                if (
                  !previewSavedEntry &&
                  displayedRecord?.hasSynced &&
                  autoFollow
                ) {
                  setAutoFollow(false);
                }
              }}
              onTouchMove={() => {
                if (
                  !previewSavedEntry &&
                  displayedRecord?.hasSynced &&
                  autoFollow
                ) {
                  setAutoFollow(false);
                }
              }}
              className="flex-1 overflow-y-auto px-6 py-7"
            >
              {loading || isManualSearching ? (
                <div className="space-y-4 py-4" aria-busy="true">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-5 rounded-md bg-white/[0.06] animate-pulse"
                      style={{ width: `${55 + ((idx * 17) % 38)}%` }}
                    />
                  ))}
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-red-500/25 bg-red-500/10 p-5 text-sm text-red-200 space-y-3">
                  <p>{error}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="inline-flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reintentar
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenCustomEditor}
                      className="inline-flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Escribir letra manualmente
                    </button>
                  </div>
                </div>
              ) : !displayedRecord ? (
                <div className="flex flex-col items-center justify-center text-center py-14 px-4">
                  <div className="h-14 w-14 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mb-4">
                    <FileText className="h-6 w-6 text-[#787886]" />
                  </div>
                  <h3 className="text-base font-semibold text-white">
                    No encontramos letra para esta canción
                  </h3>
                  <p className="text-sm text-[#8E8E9B] max-w-sm mt-2 leading-relaxed">
                    Prueba ajustando la búsqueda arriba o escribe y guarda tu
                    propia letra offline con el botón «Escribir letra».
                  </p>
                </div>
              ) : displayedRecord.instrumental ? (
                <div className="flex flex-col items-center justify-center text-center py-16 px-4">
                  <div className="h-14 w-14 rounded-2xl bg-[#FF3B4E]/10 border border-[#FF3B4E]/25 flex items-center justify-center mb-4">
                    <Music2 className="h-6 w-6 text-[#FF5263]" />
                  </div>
                  <h3 className="text-base font-semibold text-white">
                    Pista instrumental
                  </h3>
                  <p className="text-sm text-[#8E8E9B] max-w-sm mt-2">
                    Esta canción está registrada como instrumental y no contiene
                    letra vocal.
                  </p>
                </div>
              ) : displayedRecord.hasSynced ? (
                <div className="space-y-2 pb-16">
                  {displayedRecord.syncedLyrics.map((line, index) => {
                    const isActive = index === activeLineIndex;
                    const isPast =
                      activeLineIndex >= 0 && index < activeLineIndex;
                    const translatedLine =
                      activeTranslation?.syncedLines?.[index] || '';
                    const showTranslatedOnly =
                      translationDisplayMode === 'translated' &&
                      Boolean(translatedLine);
                    const showBilingual =
                      translationDisplayMode === 'bilingual' &&
                      Boolean(translatedLine);

                    return (
                      <button
                        key={`${line.timeSeconds}-${index}`}
                        ref={(el) => {
                          lineRefs.current[index] = el;
                        }}
                        type="button"
                        onClick={() => {
                          if (!previewSavedEntry) {
                            handleSelectLine(line.timeSeconds);
                          }
                        }}
                        className={`group w-full flex items-baseline gap-3.5 rounded-xl px-3.5 py-2.5 text-left transition-all duration-200 ${
                          isActive
                            ? 'bg-[#FF3B4E]/12 border border-[#FF3B4E]/35 text-white'
                            : isPast
                            ? 'text-[#6E6E7C] hover:text-[#D4D4DC] hover:bg-white/[0.04]'
                            : 'text-[#A0A0B0] hover:text-white hover:bg-white/[0.04]'
                        }`}
                      >
                        <span
                          className={`font-[var(--font-mono)] tabular-nums text-[11px] shrink-0 transition-opacity ${
                            isActive
                              ? 'text-[#FF5263] opacity-100'
                              : 'text-[#666675] opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {formatSeconds(line.timeSeconds)}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <span
                            className={`block leading-relaxed transition-all ${
                              isActive
                                ? 'text-lg sm:text-xl font-semibold text-white'
                                : 'text-base sm:text-[17px] font-medium'
                            }`}
                          >
                            {showTranslatedOnly ? translatedLine : line.text}
                          </span>
                          {showBilingual && (
                            <span
                              className={`block leading-snug ${
                                isActive
                                  ? 'text-sm sm:text-base text-[#D6DCED]'
                                  : isPast
                                  ? 'text-xs sm:text-sm text-[#788096]'
                                  : 'text-xs sm:text-sm text-[#A6B2CA]'
                              }`}
                            >
                              {translatedLine}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-4 pb-10">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-xs text-[#9898A6]">
                    Letra sin marcas de tiempo sincronizadas para esta versión.
                  </div>
                  {activeTranslation &&
                  translationDisplayMode !== 'original' ? (
                    <div className="space-y-2.5">
                      {(displayedRecord.plainLyrics || '')
                        .split(/\r?\n/)
                        .map((origLine, idx) => {
                          const transLine =
                            activeTranslation.plainLines[idx] ?? '';
                          if (!origLine.trim() && !transLine.trim()) {
                            return <div key={idx} className="h-3" />;
                          }
                          if (translationDisplayMode === 'translated') {
                            return (
                              <p
                                key={idx}
                                className="text-base sm:text-[17px] leading-7 text-[#E2E2EC]"
                              >
                                {transLine || origLine}
                              </p>
                            );
                          }
                          return (
                            <div key={idx} className="space-y-0.5">
                              <p className="text-base sm:text-[17px] leading-7 text-white font-medium">
                                {origLine}
                              </p>
                              {transLine && (
                                <p className="text-sm leading-6 text-[#A6B2CA]">
                                  {transLine}
                                </p>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <p className="whitespace-pre-line text-base sm:text-[17px] leading-8 text-[#D8D8E2] font-normal">
                      {displayedRecord.plainLyrics}
                    </p>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Footer */}
        <div className="px-6 py-3 border-t border-white/[0.08] bg-[#0B0B0F] flex items-center justify-between text-[11px] text-[#7A7A88]">
          <span>
            {isPlaying ? 'Reproduciendo en tiempo real' : 'En pausa'}
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="font-[var(--font-mono)] tabular-nums">
              {formatSeconds(currentTime)}
            </span>
          </span>
          <span>LRCLIB + Caché Offline · 0 pts YouTube</span>
        </div>
      </div>
    </div>
  );
};
