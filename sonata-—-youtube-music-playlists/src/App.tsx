import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CarFront,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Disc3,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  Gamepad2,
  GripVertical,
  HardDrive,
  Heart,
  Home,
  Layers,
  LayoutGrid,
  Link2,
  ListMusic,
  ListPlus,
  LogOut,
  Maximize2,
  Menu,
  Music,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  clearCachedToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/auth';
import {
  addTrackToPlaylist,
  clearYouTubeCaches,
  countOrderChanges,
  createPlaylist,
  deletePlaylist,
  fetchLikedTracks,
  fetchMyChannel,
  fetchMyPlaylists,
  fetchPlaylistById,
  fetchPlaylistTracks,
  fetchRotatedRecommendations,
  formatSeconds,
  formatTotalDuration,
  generateTasteTempPlaylist,
  getCachedAutoQueuePool,
  getFriendlyYouTubeError,
  invalidateLikedDerivedCaches,
  invalidatePlaylistCache,
  LikedFilterMode,
  PlaylistTrack,
  PrivacyStatus,
  RecommendationCategory,
  removeTrackFromPlaylist,
  savePlaylistOrder,
  searchMusicVideos,
  updatePlaylistDetails,
  YouTubeApiError,
  YouTubeChannel,
  YouTubePlaylist,
  YouTubeSearchResult,
} from './lib/youtube';
import {
  getQuotaSnapshot,
  isCreatorEmail,
  QuotaSnapshot,
  subscribeQuota,
} from './lib/quotaTracker';
import { startQuotaSync, stopQuotaSync } from './lib/quotaSync';
import { LocalTrack, revokeLocalTracks } from './lib/localAudio';
import {
  clearSavedLocalTracksInDb,
  deleteLocalPlaylistFromDb,
  deleteLocalTrackFromDb,
  listLocalPlaylistsFromDb,
  loadSavedLocalTracksFromDb,
  LocalPlaylist,
  saveLocalPlaylistToDb,
  saveLocalTracksToDb,
  getTrackPlayCountMap,
  saveSingleLocalTrackToDb,
} from './lib/localStore';
import { SignInView } from './components/SignInView';
import { CreateEditPlaylistModal } from './components/CreateEditPlaylistModal';
import { ImportPlaylistModal } from './components/ImportPlaylistModal';
import { ExportPlaylistModal } from './components/ExportPlaylistModal';
import { LocalLibraryView } from './components/LocalLibraryView';
import { StudioView } from './components/StudioView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { AddTracksDrawer } from './components/AddTracksDrawer';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlaylistSelectorModal } from './components/PlaylistSelectorModal';
import { SettingsModal } from './components/SettingsModal';
import { WidgetsWorkspace } from './components/WidgetsWorkspace';
import { SecretUserDiscModal } from './components/SecretUserDiscModal';
import { DesktopHomeView } from './components/DesktopHomeView';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { FloatingWidgetsDock } from './components/FloatingWidgetsDock';
import { MasterCollectionModal } from './components/MasterCollectionModal';
import {
  loadMasterCollection,
  MasterCollectionSnapshot,
  mergeTracksIntoMaster,
  saveMasterCollection,
} from './lib/masterCollection';
import {
  clearLikedExceptions,
  LikedExceptionsMap,
  loadLikedExceptions,
  setLikedException,
} from './lib/likedExceptions';
import {
  clearResumeSession,
  loadResumeSession,
  SavedSessionState,
  saveResumeSession,
} from './lib/sessionPersistence';
import {
  clearAllUnavailableVideos,
  findDuplicateTracks,
  loadUnavailableMap,
  markVideoUnavailable,
  normalizeTrackSignature,
  UnavailableRecord,
} from './lib/unavailableTracks';
import {
  FloatingWidgetId,
  loadAutoQueueEnabled,
  loadFloatingWidgetIds,
  saveAutoQueueEnabled,
  saveFloatingWidgetIds,
} from './lib/sonataBackup';
import {
  applyPreferencesToDocument,
  DEFAULT_HOME_DESKTOP_PREFS,
  DEFAULT_USER_PREFERENCES,
  fetchUserPreferencesFromFirestore,
  HomeDesktopPrefs,
  loadHomeDesktopPrefs,
  loadLocalPreferences,
  saveHomeDesktopPrefs,
  saveLocalPreferences,
  saveUserPreferencesToFirestore,
  UserPreferences,
} from './lib/userPreferences';
import {
  applyExtendedAppearanceToDocument,
  decodeThemeFromHash,
  DEFAULT_EXTENDED_APPEARANCE,
  ExtendedAppearance,
  ExtendedBgMode,
  extractVibrantColorFromImage,
  loadExtendedAppearance,
  loadPlaylistThemeMap,
  loadSavedUserThemes,
  LORE_ENGINE_PALETTE,
  PlaylistThemeMap,
  saveExtendedAppearance,
  SavedUserTheme,
  savePlaylistThemeMap,
  saveSavedUserThemes,
} from './lib/appearanceStudio';
import {
  ASSISTANT_EQ_PRESETS,
  AssistantAction,
} from './lib/geminiAssistant';
import { GeminiAssistantWidget } from './components/GeminiAssistantWidget';
import { AnimatedAmbientBg } from './components/AnimatedAmbientBg';
import { ZenFocusOverlay } from './components/ZenFocusOverlay';
import { ShareThemeModal } from './components/ShareThemeModal';
import { GamingModeOverlay } from './components/GamingModeOverlay';
import { DriveModeOverlay } from './components/DriveModeOverlay';
import { PlaylistQrModal } from './components/PlaylistQrModal';
import {
  acquireWakeLock,
  loadMobilePrefs,
  MobilePrefs,
  releaseWakeLock,
  saveMobilePrefs,
  setHapticsEnabledGlobal,
  triggerHaptic,
} from './lib/mobileFeatures';
import {
  ensureUserDirectoryRegistration,
  UserDirectoryEntry,
} from './lib/userRegistry';
import {
  PlayableTrack,
  RepeatMode,
  YouTubePlayerBar,
} from './components/YouTubePlayerBar';

const EMPTY_PLAYLIST_COVER =
  '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg';

const PRIVACY_LABELS: Record<PrivacyStatus, string> = {
  private: 'Privada',
  unlisted: 'No listada',
  public: 'Pública',
};

type ActiveTab = 'home' | 'library' | 'explore' | 'local' | 'studio';

export default function App() {
  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [channel, setChannel] = useState<YouTubeChannel | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const needsConsentRetryRef = React.useRef(false);

  // Navigation & layout (defaults to Desktop Home; switching tabs never pauses active audio)
  const [homePrefs, setHomePrefs] = useState<HomeDesktopPrefs>(() =>
    loadHomeDesktopPrefs(null)
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    () => loadHomeDesktopPrefs(null).startPage
  );
  const hasAppliedInitialStartTabRef = React.useRef(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [playlistSelectorOpen, setPlaylistSelectorOpen] = useState(false);
  const [sidebarAccountOpen, setSidebarAccountOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<
    'appearance' | 'widgets' | 'extras'
  >('appearance');
  const [secretDiscOpen, setSecretDiscOpen] = useState(false);
  const [userDirectoryEntry, setUserDirectoryEntry] =
    useState<UserDirectoryEntry | null>(null);
  const [isSavingPrefsCloud, setIsSavingPrefsCloud] = useState(false);
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(() => {
    const initial = loadLocalPreferences(null);
    applyPreferencesToDocument(initial);
    return initial;
  });
  const [extendedAppearance, setExtendedAppearance] =
    useState<ExtendedAppearance>(() => {
      const initial = loadExtendedAppearance(null);
      return initial;
    });
  const [savedThemes, setSavedThemes] = useState<SavedUserTheme[]>(() =>
    loadSavedUserThemes(null)
  );
  const [playlistThemeMap, setPlaylistThemeMap] = useState<PlaylistThemeMap>(
    () => loadPlaylistThemeMap(null)
  );
  const [dynamicAccentHex, setDynamicAccentHex] = useState<string | null>(null);
  const [zenOpen, setZenOpen] = useState(false);
  const [gamingModeOpen, setGamingModeOpen] = useState(false);
  const [driveModeOpen, setDriveModeOpen] = useState(false);
  const [assistantDrawerOpen, setAssistantDrawerOpen] = useState(false);
  const [playlistQrTarget, setPlaylistQrTarget] = useState<{
    id: string;
    title: string;
    itemCount?: number;
  } | null>(null);
  const pendingQrPlaylistRef = React.useRef<{ id: string; shuffle: boolean } | null>(null);
  const [shareThemeTarget, setShareThemeTarget] =
    useState<SavedUserTheme | null>(null);
  const [dayNightHour, setDayNightHour] = useState<number>(() =>
    new Date().getHours()
  );
  const [mobilePrefs, setMobilePrefs] = useState<MobilePrefs>(() => {
    const initial = loadMobilePrefs(null);
    setHapticsEnabledGlobal(initial.hapticsEnabled);
    return initial;
  });
  const prefsSyncTimerRef = React.useRef<number | null>(null);

  // Synced live audio FX, sleep timer, and recent history for Player Bar & Widgets
  const [sleepMode, setSleepMode] = useState<'off' | 'timer' | 'end_of_track'>(
    'off'
  );
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);
  const [eqBands, setEqBands] = useState<
    [number, number, number, number, number]
  >([0, 0, 0, 0, 0]);
  const [karaokeMode, setKaraokeMode] = useState(false);
  const [crossfadeSec, setCrossfadeSec] = useState(0);
  const [recentHistory, setRecentHistory] = useState<PlayableTrack[]>([]);

  // Local offline folder library, offline playlists & studio
  const [localTracks, setLocalTracks] = useState<LocalTrack[]>([]);
  const [localFolderName, setLocalFolderName] = useState('');
  const [localPlaylists, setLocalPlaylists] = useState<LocalPlaylist[]>([]);
  const [studioInitialTrack, setStudioInitialTrack] =
    useState<LocalTrack | null>(null);
  const localTracksRef = React.useRef<LocalTrack[]>([]);
  localTracksRef.current = localTracks;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [{ tracks: saved, folderName }, savedPlaylists] =
          await Promise.all([
            loadSavedLocalTracksFromDb(),
            listLocalPlaylistsFromDb(),
          ]);
        if (cancelled) {
          revokeLocalTracks(saved);
          return;
        }
        if (saved.length > 0) {
          setLocalTracks((prev) => (prev.length === 0 ? saved : prev));
          setLocalFolderName((prev) => prev || folderName || 'Guardadas offline');
        }
        if (savedPlaylists.length > 0) {
          setLocalPlaylists(savedPlaylists);
        }
      } catch {
        // IndexedDB may be unavailable in restricted contexts
      }
    })();

    return () => {
      cancelled = true;
      revokeLocalTracks(localTracksRef.current);
    };
  }, []);

  // Playlists state
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [importedPlaylists, setImportedPlaylists] = useState<YouTubePlaylist[]>(
    []
  );
  const importedPlaylistsRef = React.useRef<YouTubePlaylist[]>([]);
  importedPlaylistsRef.current = importedPlaylists;
  const [tempMix, setTempMix] = useState<{
    playlist: YouTubePlaylist;
    tracks: PlaylistTrack[];
  } | null>(null);
  const tempMixRef = React.useRef(tempMix);
  tempMixRef.current = tempMix;
  const [isGeneratingTempMix, setIsGeneratingTempMix] = useState(false);
  const usedTempMixTitlesRef = React.useRef<Set<string>>(new Set());
  const prevSelectedPlaylistIdRef = React.useRef<string | null>(null);
  const [likedPlaylist, setLikedPlaylist] = useState<YouTubePlaylist | null>(
    null
  );
  const [likedFilterMode, setLikedFilterMode] = useState<LikedFilterMode>(() => {
    try {
      const saved = window.localStorage.getItem('sonata_liked_filter_mode_v1');
      if (saved === 'music' || saved === 'flexible' || saved === 'all') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'music';
  });
  const likedFilterModeRef = React.useRef<LikedFilterMode>(likedFilterMode);
  likedFilterModeRef.current = likedFilterMode;
  useEffect(() => {
    try {
      window.localStorage.setItem('sonata_liked_filter_mode_v1', likedFilterMode);
    } catch {
      // ignore storage errors
    }
  }, [likedFilterMode]);
  const [likedExceptions, setLikedExceptions] = useState<LikedExceptionsMap>(
    () => loadLikedExceptions()
  );
  const [autoQueueEnabled, setAutoQueueEnabled] = useState<boolean>(() =>
    loadAutoQueueEnabled()
  );
  const [floatingWidgetIds, setFloatingWidgetIds] = useState<
    FloatingWidgetId[]
  >(() => loadFloatingWidgetIds());
  const likedExceptionsCount = useMemo(
    () => Object.keys(likedExceptions).length,
    [likedExceptions]
  );
  const [masterSnapshot, setMasterSnapshot] =
    useState<MasterCollectionSnapshot | null>(null);
  const masterSnapshotRef = React.useRef<MasterCollectionSnapshot | null>(null);
  masterSnapshotRef.current = masterSnapshot;
  const [masterModalOpen, setMasterModalOpen] = useState(false);
  const [isUpdatingMaster, setIsUpdatingMaster] = useState(false);
  const [masterProgressText, setMasterProgressText] = useState<string | null>(
    null
  );
  useEffect(() => {
    let active = true;
    loadMasterCollection(user?.uid || null).then((snap) => {
      if (active) setMasterSnapshot(snap);
    });
    return () => {
      active = false;
    };
  }, [user?.uid]);
  const [playlistFilter, setPlaylistFilter] = useState('');
  const [sidebarListsOpen, setSidebarListsOpen] = useState(true);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const [libraryDiagnostic, setLibraryDiagnostic] = useState<{
    message: string;
    needsReauth: boolean;
    isApiDisabled: boolean;
    isNoChannel: boolean;
  } | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    null
  );

  // Tracks state (saved vs draft order)
  const [savedTracks, setSavedTracks] = useState<PlaylistTrack[]>([]);
  const [draftTracks, setDraftTracks] = useState<PlaylistTrack[]>([]);
  const [trackFilter, setTrackFilter] = useState('');
  const [viewSort, setViewSort] = useState<
    'original' | 'title' | 'artist' | 'duration' | 'plays'
  >('original');
  const [masterSmartFilter, setMasterSmartFilter] = useState<
    'all' | 'most_played' | 'short' | 'long' | 'duplicates' | 'unavailable'
  >('all');
  const [unavailableMap, setUnavailableMap] = useState<
    Record<string, UnavailableRecord>
  >(() => loadUnavailableMap());
  const [playCountVersion, setPlayCountVersion] = useState(0);
  const [visibleTrackLimit, setVisibleTrackLimit] = useState(80);
  const loadMoreSentinelRef = React.useRef<HTMLDivElement | null>(null);
  const [pendingResumeSession, setPendingResumeSession] =
    useState<SavedSessionState | null>(() => loadResumeSession());
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  const [tracksError, setTracksError] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Playback state
  const [queue, setQueue] = useState<PlayableTrack[]>([]);
  const originalQueueRef = React.useRef<PlayableTrack[]>([]);
  const [originalQueueVersion, setOriginalQueueVersion] = useState(0);
  const playedKeysRef = React.useRef<Set<string>>(new Set());
  const [currentTrack, setCurrentTrack] = useState<PlayableTrack | null>(null);
  const currentTrackRef = React.useRef<PlayableTrack | null>(null);
  currentTrackRef.current = currentTrack;
  const playlistsRef = React.useRef<YouTubePlaylist[]>([]);
  playlistsRef.current = playlists;
  const [isPlaying, setIsPlaying] = useState(false);
  const [shufflePlay, setShufflePlay] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [shufflingPlaylistId, setShufflingPlaylistId] = useState<string | null>(
    null
  );
  const skipNextAutoLoadIdRef = React.useRef<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  // Modals & Drawers
  const [playlistModal, setPlaylistModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
  }>({ open: false, mode: 'create' });
  const [isSavingPlaylistMeta, setIsSavingPlaylistMeta] = useState(false);
  const [playlistModalError, setPlaylistModalError] = useState<string | null>(
    null
  );
  const [addTracksOpen, setAddTracksOpen] = useState(false);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [isImportingPlaylist, setIsImportingPlaylist] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  // Clone read-only playlist (Likes or imported) into user's own editable playlist
  const [confirmCloneOpen, setConfirmCloneOpen] = useState(false);
  const [isCloningPlaylist, setIsCloningPlaylist] = useState(false);
  const [cloneProgress, setCloneProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);

  // Confirmation dialogs
  const [confirmSaveOrderOpen, setConfirmSaveOrderOpen] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [saveOrderProgress, setSaveOrderProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);

  const [trackToRemove, setTrackToRemove] = useState<PlaylistTrack | null>(
    null
  );
  const [isRemovingTrack, setIsRemovingTrack] = useState(false);

  const [confirmDeletePlaylistOpen, setConfirmDeletePlaylistOpen] =
    useState(false);
  const [isDeletingPlaylist, setIsDeletingPlaylist] = useState(false);

  // Explore & Rotating Recommendations state
  const [exploreQuery, setExploreQuery] = useState('');
  const [exploreMusicOnly, setExploreMusicOnly] = useState(true);
  const [exploreResults, setExploreResults] = useState<YouTubeSearchResult[]>(
    []
  );
  const [isExploring, setIsExploring] = useState(false);
  const [hasExplored, setHasExplored] = useState(false);
  const [recCategory, setRecCategory] =
    useState<RecommendationCategory>('global');
  const [recommendations, setRecommendations] = useState<YouTubeSearchResult[]>(
    []
  );
  const [recContextLabel, setRecContextLabel] = useState('');
  const [isLoadingRecommendations, setIsLoadingRecommendations] =
    useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const rotationStepRef = React.useRef<number>(
    (() => {
      try {
        const prev = parseInt(
          window.sessionStorage.getItem('sonata_rec_step') || '-1',
          10
        );
        const next = Number.isFinite(prev) ? prev + 1 : Math.floor(Math.random() * 10);
        window.sessionStorage.setItem('sonata_rec_step', String(next));
        return next;
      } catch {
        return Math.floor(Math.random() * 10);
      }
    })()
  );
  const seenRecIdsRef = React.useRef<Set<string>>(new Set());
  const [exploreTargetPlaylistId, setExploreTargetPlaylistId] =
    useState<string>('');
  const [pendingExploreAdd, setPendingExploreAdd] =
    useState<YouTubeSearchResult | null>(null);
  const [isAddingExploreTrack, setIsAddingExploreTrack] = useState(false);

  // Per-category cache for Explore recommendations (0 pts when switching tabs back & forth)
  const recCategoryCacheRef = React.useRef<
    Map<
      RecommendationCategory,
      { tracks: YouTubeSearchResult[]; contextLabel: string }
    >
  >(new Map());

  // Creator-only YouTube quota snapshot
  const [quotaSnapshot, setQuotaSnapshot] = useState<QuotaSnapshot>(() =>
    getQuotaSnapshot()
  );

  useEffect(() => {
    return subscribeQuota((snap) => setQuotaSnapshot(snap));
  }, []);

  useEffect(() => {
    if (user && token) {
      startQuotaSync(user);
    } else if (!user) {
      stopQuotaSync();
    }
  }, [user, token]);

  useEffect(() => {
    return () => {
      stopQuotaSync();
      if (prefsSyncTimerRef.current !== null) {
        window.clearTimeout(prefsSyncTimerRef.current);
      }
    };
  }, []);

  // Load and isolate visual & widget preferences per user (never affects other users)
  // Also auto-assign sequential user number (#0 creator, #1, #2...) in Firestore
  useEffect(() => {
    let cancelled = false;
    const uid = user?.uid || null;
    const localPrefs = loadLocalPreferences(uid);
    const nextExt = loadExtendedAppearance(uid);
    const nextSavedThemes = loadSavedUserThemes(uid);
    const nextPlaylistMap = loadPlaylistThemeMap(uid);
    const nextHomePrefs = loadHomeDesktopPrefs(uid);
    const nextMobilePrefs = loadMobilePrefs(uid);
    setUserPrefs(localPrefs);
    setExtendedAppearance(nextExt);
    setSavedThemes(nextSavedThemes);
    setPlaylistThemeMap(nextPlaylistMap);
    setHomePrefs(nextHomePrefs);
    setMobilePrefs(nextMobilePrefs);
    setHapticsEnabledGlobal(nextMobilePrefs.hapticsEnabled);
    applyPreferencesToDocument(localPrefs);
    applyExtendedAppearanceToDocument(nextExt, localPrefs.accentHex, null);
    if (uid && !hasAppliedInitialStartTabRef.current) {
      hasAppliedInitialStartTabRef.current = true;
      const params = new URLSearchParams(window.location.search);
      const shortcut = params.get('shortcut');
      if (shortcut === 'local' || shortcut === 'studio' || shortcut === 'library') {
        setActiveTab(shortcut);
      } else {
        setActiveTab(nextHomePrefs.startPage);
      }
    }

    if (user && user.emailVerified) {
      fetchUserPreferencesFromFirestore(user).then((cloudPrefs) => {
        if (cancelled || !cloudPrefs) return;
        setUserPrefs(cloudPrefs);
        applyPreferencesToDocument(cloudPrefs);
        applyExtendedAppearanceToDocument(nextExt, cloudPrefs.accentHex, null);
        saveLocalPreferences(user.uid, cloudPrefs);
      });

      ensureUserDirectoryRegistration(user)
        .then((entry) => {
          if (!cancelled && entry) {
            setUserDirectoryEntry(entry);
          }
        })
        .catch(() => {
          // Non-fatal if offline; clicking the disc button retries registration
        });
    } else {
      setUserDirectoryEntry(null);
    }

    return () => {
      cancelled = true;
      if (prefsSyncTimerRef.current !== null) {
        window.clearTimeout(prefsSyncTimerRef.current);
        prefsSyncTimerRef.current = null;
      }
    };
  }, [user]);

  // Refresh hour every minute when automatic Day/Night switching is enabled
  useEffect(() => {
    if (!extendedAppearance.autoDayNight) return;
    setDayNightHour(new Date().getHours());
    const id = window.setInterval(() => {
      setDayNightHour(new Date().getHours());
    }, 60_000);
    return () => window.clearInterval(id);
  }, [extendedAppearance.autoDayNight]);

  // Compute effective background mode (Per-playlist override > Auto Day/Night > Base)
  const effectiveBgMode: ExtendedBgMode = useMemo(() => {
    if (
      extendedAppearance.perPlaylistTheme &&
      activeTab === 'library' &&
      selectedPlaylistId &&
      playlistThemeMap[selectedPlaylistId]
    ) {
      return playlistThemeMap[selectedPlaylistId];
    }
    if (extendedAppearance.autoDayNight) {
      const isDay = dayNightHour >= 7 && dayNightHour < 19;
      return isDay ? extendedAppearance.dayBgMode : extendedAppearance.nightBgMode;
    }
    return extendedAppearance.bgMode;
  }, [
    extendedAppearance.perPlaylistTheme,
    extendedAppearance.autoDayNight,
    extendedAppearance.dayBgMode,
    extendedAppearance.nightBgMode,
    extendedAppearance.bgMode,
    activeTab,
    selectedPlaylistId,
    playlistThemeMap,
    dayNightHour,
  ]);

  // Import shared theme from URL hash (#sonata-theme=...) when opened from QR / link
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash.includes('sonata-theme=')) {
      return;
    }
    const decoded = decodeThemeFromHash(window.location.hash);
    if (!decoded) return;
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`
      );
    } catch {
      // ignore
    }
    const uid = user?.uid || null;
    setSavedThemes((prev) => {
      const next = [decoded, ...prev].slice(0, 24);
      saveSavedUserThemes(uid, next);
      return next;
    });
    const nextPrefs: UserPreferences = {
      ...userPrefs,
      themeId: 'custom',
      accentHex: decoded.accentHex,
      radiusStyle: decoded.radiusStyle,
      surfaceStyle: decoded.surfaceStyle,
    };
    const nextExt: ExtendedAppearance = {
      ...extendedAppearance,
      ...decoded.extended,
      activeSavedThemeId: decoded.id,
    };
    setUserPrefs(nextPrefs);
    saveLocalPreferences(uid, nextPrefs);
    setExtendedAppearance(nextExt);
    saveExtendedAppearance(uid, nextExt);
    setToastMessage({
      type: 'info',
      text: `Tema compartido «${decoded.name}» aplicado.`,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Read PWA app shortcut query parameter (?shortcut=local|studio|library) once on mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const shortcut = params.get('shortcut');
      if (shortcut === 'local' || shortcut === 'studio' || shortcut === 'library') {
        setActiveTab(shortcut);
        hasAppliedInitialStartTabRef.current = true;
        params.delete('shortcut');
        const nextSearch = params.toString();
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
        );
      }
    } catch {
      // ignore
    }
  }, []);

  // Capture #sonata-playlist=<id>&shuffle=1 hash from QR / NFC tag on startup
  useEffect(() => {
    try {
      const hash = window.location.hash || '';
      if (!hash.includes('sonata-playlist=')) return;
      const match = hash.match(/sonata-playlist=([^&]+)/);
      if (!match?.[1]) return;
      const id = decodeURIComponent(match[1]);
      const wantsShuffle = hash.includes('shuffle=1');
      pendingQrPlaylistRef.current = { id, shuffle: wantsShuffle };
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`
      );
      if (id === '__LIKED__' || id === '__MASTER__') {
        setActiveTab('library');
        setSelectedPlaylistId(id);
      }
    } catch {
      // ignore
    }
  }, []);

  // Sync Wake Lock when enabled and playing / in Zen Mode / using Studio / or in Drive Mode
  useEffect(() => {
    const shouldLock =
      driveModeOpen ||
      (mobilePrefs.wakeLockEnabled &&
        (isPlaying || zenOpen || activeTab === 'studio'));
    if (!shouldLock) {
      void releaseWakeLock();
      return;
    }
    void acquireWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseWakeLock();
    };
  }, [mobilePrefs.wakeLockEnabled, isPlaying, zenOpen, driveModeOpen, activeTab]);

  // Keep extended appearance tokens synced cleanly after base preferences
  useEffect(() => {
    applyPreferencesToDocument(userPrefs);
    applyExtendedAppearanceToDocument(
      extendedAppearance,
      userPrefs.accentHex,
      dynamicAccentHex,
      effectiveBgMode
    );
  }, [userPrefs, extendedAppearance, dynamicAccentHex, effectiveBgMode]);

  // Extract vibrant accent color from current track cover when dynamic mode is on
  useEffect(() => {
    let cancelled = false;
    if (
      !extendedAppearance.dynamicCoverColor ||
      !currentTrack?.thumbnailUrl ||
      currentTrack.source === 'local'
    ) {
      setDynamicAccentHex(null);
      return;
    }
    extractVibrantColorFromImage(currentTrack.thumbnailUrl).then((hex) => {
      if (!cancelled) setDynamicAccentHex(hex);
    });
    return () => {
      cancelled = true;
    };
  }, [
    extendedAppearance.dynamicCoverColor,
    currentTrack?.thumbnailUrl,
    currentTrack?.source,
  ]);

  // Keep per-user recent playback history updated for the Recent History widget
  useEffect(() => {
    const uid = user?.uid || 'guest';
    try {
      const raw = window.localStorage.getItem(`sonata_recent_history_v1_${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecentHistory(parsed.slice(0, 10));
          return;
        }
      }
    } catch {
      // ignore
    }
    setRecentHistory([]);
  }, [user?.uid]);

  useEffect(() => {
    if (!currentTrack) return;
    const uid = user?.uid || 'guest';
    setRecentHistory((prev) => {
      const filtered = prev.filter(
        (t) => !(t.id === currentTrack.id && t.videoId === currentTrack.videoId)
      );
      const next = [currentTrack, ...filtered].slice(0, 10);
      try {
        // Persist lightweight metadata (strip volatile blob URLs on local tracks)
        const serializable = next.map((t) =>
          t.source === 'local' ? { ...t, localUrl: undefined } : t
        );
        window.localStorage.setItem(
          `sonata_recent_history_v1_${uid}`,
          JSON.stringify(serializable)
        );
      } catch {
        // ignore
      }
      return next;
    });
  }, [currentTrack, user?.uid]);

  const isCreator = useMemo(
    () => isCreatorEmail(user?.email),
    [user?.email]
  );

  const showToast = useCallback((type: 'info' | 'error', text: string) => {
    setToastMessage({ type, text });
  }, []);

  const handleChangePreferences = useCallback(
    (next: UserPreferences) => {
      setUserPrefs(next);
      applyPreferencesToDocument(next);
      saveLocalPreferences(user?.uid || null, next);

      if (prefsSyncTimerRef.current !== null) {
        window.clearTimeout(prefsSyncTimerRef.current);
        prefsSyncTimerRef.current = null;
      }

      if (user && user.emailVerified) {
        const targetUser = user;
        setIsSavingPrefsCloud(true);
        prefsSyncTimerRef.current = window.setTimeout(async () => {
          prefsSyncTimerRef.current = null;
          await saveUserPreferencesToFirestore(targetUser, next);
          setIsSavingPrefsCloud(false);
        }, 450);
      }
    },
    [user]
  );

  const handleChangeHomePreferences = useCallback(
    (next: HomeDesktopPrefs) => {
      setHomePrefs(next);
      saveHomeDesktopPrefs(user?.uid || null, next);
    },
    [user?.uid]
  );

  const handleChangeMobilePrefs = useCallback(
    (next: MobilePrefs) => {
      setMobilePrefs(next);
      setHapticsEnabledGlobal(next.hapticsEnabled);
      saveMobilePrefs(user?.uid || null, next);
    },
    [user?.uid]
  );

  const handleChangeExtendedAppearance = useCallback(
    (next: ExtendedAppearance) => {
      setExtendedAppearance(next);
      saveExtendedAppearance(user?.uid || null, next);
    },
    [user?.uid]
  );

  const handleSaveCurrentTheme = useCallback(
    (name: string) => {
      const id = `theme_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const entry: SavedUserTheme = {
        id,
        name,
        accentHex: userPrefs.accentHex,
        radiusStyle: userPrefs.radiusStyle,
        surfaceStyle: userPrefs.surfaceStyle,
        extended: { ...extendedAppearance, activeSavedThemeId: id },
        createdAt: Date.now(),
      };
      setSavedThemes((prev) => {
        const next = [entry, ...prev].slice(0, 24);
        saveSavedUserThemes(user?.uid || null, next);
        return next;
      });
      handleChangeExtendedAppearance({
        ...extendedAppearance,
        activeSavedThemeId: id,
      });
      showToast('info', `Tema «${name}» guardado.`);
    },
    [
      user?.uid,
      userPrefs.accentHex,
      userPrefs.radiusStyle,
      userPrefs.surfaceStyle,
      extendedAppearance,
      handleChangeExtendedAppearance,
      showToast,
    ]
  );

  const handleApplySavedTheme = useCallback(
    (theme: SavedUserTheme) => {
      handleChangePreferences({
        ...userPrefs,
        themeId: 'custom',
        accentHex: theme.accentHex,
        radiusStyle: theme.radiusStyle,
        surfaceStyle: theme.surfaceStyle,
      });
      handleChangeExtendedAppearance({
        ...theme.extended,
        activeSavedThemeId: theme.id,
      });
      showToast('info', `Tema «${theme.name}» aplicado.`);
    },
    [
      userPrefs,
      handleChangePreferences,
      handleChangeExtendedAppearance,
      showToast,
    ]
  );

  const handleDeleteSavedTheme = useCallback(
    (id: string) => {
      setSavedThemes((prev) => {
        const next = prev.filter((t) => t.id !== id);
        saveSavedUserThemes(user?.uid || null, next);
        return next;
      });
      if (extendedAppearance.activeSavedThemeId === id) {
        handleChangeExtendedAppearance({
          ...extendedAppearance,
          activeSavedThemeId: null,
        });
      }
      showToast('info', 'Tema eliminado.');
    },
    [
      user?.uid,
      extendedAppearance,
      handleChangeExtendedAppearance,
      showToast,
    ]
  );

  const handleImportSavedTheme = useCallback(
    (theme: SavedUserTheme) => {
      setSavedThemes((prev) => {
        const next = [theme, ...prev].slice(0, 24);
        saveSavedUserThemes(user?.uid || null, next);
        return next;
      });
      handleChangePreferences({
        ...userPrefs,
        themeId: 'custom',
        accentHex: theme.accentHex,
        radiusStyle: theme.radiusStyle,
        surfaceStyle: theme.surfaceStyle,
      });
      handleChangeExtendedAppearance({
        ...theme.extended,
        activeSavedThemeId: theme.id,
      });
    },
    [user?.uid, userPrefs, handleChangePreferences, handleChangeExtendedAppearance]
  );

  const handleResetPreferences = useCallback(() => {
    const resetExt = { ...DEFAULT_EXTENDED_APPEARANCE };
    handleChangePreferences({ ...DEFAULT_USER_PREFERENCES });
    handleChangeExtendedAppearance(resetExt);
    setDynamicAccentHex(null);
    showToast('info', 'Estilo visual original restablecido para tu cuenta.');
  }, [handleChangePreferences, handleChangeExtendedAppearance, showToast]);

  const openSettings = useCallback(
    (tab: 'appearance' | 'widgets' = 'appearance') => {
      setSettingsInitialTab(tab);
      setSettingsOpen(true);
      setMobileSidebarOpen(false);
    },
    []
  );

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const handleAuthExpired = useCallback(() => {
    clearCachedToken();
    setToken(null);
    if (currentTrackRef.current || playlistsRef.current.length > 0) {
      setSessionExpired(true);
    } else {
      setNeedsAuth(true);
      setAuthError(
        'Tu sesión de Google expiró. Vuelve a iniciar sesión para sincronizar con YouTube.'
      );
    }
  }, []);

  // Load user's channel, owned playlists, and Liked Music/Videos
  const loadLibrary = useCallback(
    async (accessToken: string, preferredPlaylistId?: string) => {
      setIsLoadingPlaylists(true);
      setLibraryDiagnostic(null);
      try {
        const currentLikedFilterMode = likedFilterModeRef.current;
        const [ch, lists, likedItems] = await Promise.all([
          fetchMyChannel(accessToken),
          fetchMyPlaylists(accessToken),
          fetchLikedTracks(accessToken, currentLikedFilterMode).catch(
            () => [] as PlaylistTrack[]
          ),
        ]);

        setChannel(ch);
        setPlaylists(lists);

        let virtualLikes: YouTubePlaylist | null = null;
        if (likedItems.length > 0) {
          virtualLikes = {
            id: '__LIKED__',
            title: 'Tus Me Gusta',
            description:
              currentLikedFilterMode === 'music'
                ? 'Solo canciones marcadas con «Me gusta» en tu cuenta de YouTube y YouTube Music (sin videos normales).'
                : currentLikedFilterMode === 'flexible'
                ? 'Modo flexible: incluye música oficial, canales - Topic, OSTs, remixes, covers y videos con letra marcados con «Me gusta».'
                : 'Todos los videos y canciones marcados con «Me gusta» en tu cuenta de YouTube.',
            privacyStatus: 'private',
            itemCount: likedItems.length,
            thumbnailUrl: likedItems[0]?.thumbnailUrl || EMPTY_PLAYLIST_COVER,
            publishedAt: '',
            channelTitle: ch?.title || 'YouTube',
            isSystemLikes: true,
          };
        }
        setLikedPlaylist(virtualLikes);

        if (!ch && lists.length === 0 && !virtualLikes) {
          setLibraryDiagnostic({
            message:
              'La cuenta conectada no tiene un canal de YouTube activo o tus listas están en otro canal (Cuenta de Marca).',
            needsReauth: true,
            isApiDisabled: false,
            isNoChannel: true,
          });
        }

        setSelectedPlaylistId((prev) => {
          const targetId = preferredPlaylistId || prev;
          if (
            targetId &&
            (lists.some((p) => p.id === targetId) ||
              (targetId === '__LIKED__' && virtualLikes) ||
              (targetId === '__TEMP_MIX__' && tempMixRef.current) ||
              importedPlaylistsRef.current.some((p) => p.id === targetId))
          ) {
            return targetId;
          }
          if (lists.length > 0) return lists[0].id;
          if (virtualLikes) return '__LIKED__';
          return null;
        });

        if (lists.length > 0) {
          setExploreTargetPlaylistId((prev) =>
            prev && lists.some((p) => p.id === prev) ? prev : lists[0].id
          );
        }
      } catch (err) {
        const diag = getFriendlyYouTubeError(err);
        if (err instanceof YouTubeApiError && err.status === 401) {
          handleAuthExpired();
          return;
        }
        setLibraryDiagnostic(diag);
      } finally {
        setIsLoadingPlaylists(false);
      }
    },
    [handleAuthExpired]
  );

  // Initialize auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (authUser, accessToken) => {
        setUser(authUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setSessionExpired(false);
        setAuthReady(true);
        loadLibrary(accessToken);
      },
      (rememberedUser) => {
        setUser(rememberedUser);
        setToken(null);
        setSessionExpired(false);
        setNeedsAuth(true);
        setAuthReady(true);
      }
    );
    return () => unsubscribe();
  }, [loadLibrary]);

  const handleLogin = async (forceSelectAccount = false) => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const res = await googleSignIn({
        selectAccount: forceSelectAccount,
        forceConsent: needsConsentRetryRef.current,
        loginHint: forceSelectAccount ? undefined : user?.email,
      });
      if (res) {
        if (!res.hasYouTubeScope) {
          clearCachedToken();
          setToken(null);
          needsConsentRetryRef.current = true;
          if (currentTrackRef.current || playlistsRef.current.length > 0) {
            setSessionExpired(true);
            showToast(
              'error',
              'Faltó conceder el permiso de YouTube. Pulsa «Reconectar Google» y marca la casilla.'
            );
          } else {
            setNeedsAuth(true);
            setAuthError(
              'Faltó conceder el permiso de YouTube en la ventana de Google. Vuelve a pulsar el botón y marca la casilla de acceso a YouTube.'
            );
          }
          return;
        }
        const wasExpiredMidSession = sessionExpired;
        needsConsentRetryRef.current = false;
        setUser(res.user);
        setToken(res.accessToken);
        setNeedsAuth(false);
        setSessionExpired(false);
        setOfflineMode(false);
        if (wasExpiredMidSession) {
          if (selectedPlaylistId && draftTracks.length > 0) {
            skipNextAutoLoadIdRef.current = selectedPlaylistId;
          }
          showToast('info', 'Sesión de YouTube renovada sin cortar tu música.');
          if (playlistsRef.current.length === 0) {
            await loadLibrary(res.accessToken);
          }
        } else {
          await loadLibrary(res.accessToken);
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No pudimos conectar con tu cuenta de Google.';
      if (currentTrackRef.current || playlistsRef.current.length > 0) {
        showToast('error', msg);
      } else {
        setAuthError(msg);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Switch Google account or YouTube Brand channel without signing out completely
  const handleSwitchAccountOrChannel = async () => {
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn({
        selectAccount: true,
        forceConsent: needsConsentRetryRef.current,
      });
      if (res) {
        if (!res.hasYouTubeScope) {
          needsConsentRetryRef.current = true;
          showToast(
            'error',
            'Debes marcar la casilla de permisos de YouTube para ver tus listas.'
          );
          return;
        }
        needsConsentRetryRef.current = false;
        setUser(res.user);
        setToken(res.accessToken);
        setNeedsAuth(false);
        setSessionExpired(false);
        setSelectedPlaylistId(null);
        setImportedPlaylists([]);
        clearYouTubeCaches();
        recCategoryCacheRef.current.clear();
        await loadLibrary(res.accessToken);
        showToast('info', 'Cuenta / canal de YouTube actualizado.');
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'No se pudo cambiar de cuenta o canal.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    stopQuotaSync();
    await logout();
    clearYouTubeCaches();
    recCategoryCacheRef.current.clear();
    setUser(null);
    setPlaylists([]);
    setImportedPlaylists([]);
    setTempMix(null);
    setLikedPlaylist(null);
    setSavedTracks([]);
    setDraftTracks([]);
    setSelectedPlaylistId(null);
    setChannel(null);
    setCurrentTrack(null);
    setIsPlaying(false);
    setLibraryDiagnostic(null);
    setOfflineMode(false);
    setSessionExpired(false);
    setNeedsAuth(true);
    const guestPrefs = loadLocalPreferences(null);
    const guestExt = loadExtendedAppearance(null);
    const guestHomePrefs = loadHomeDesktopPrefs(null);
    const guestMobilePrefs = loadMobilePrefs(null);
    hasAppliedInitialStartTabRef.current = false;
    setUserPrefs(guestPrefs);
    setExtendedAppearance(guestExt);
    setSavedThemes(loadSavedUserThemes(null));
    setPlaylistThemeMap(loadPlaylistThemeMap(null));
    setDynamicAccentHex(null);
    setHomePrefs(guestHomePrefs);
    setMobilePrefs(guestMobilePrefs);
    setHapticsEnabledGlobal(guestMobilePrefs.hapticsEnabled);
    setActiveTab(guestHomePrefs.startPage);
    applyPreferencesToDocument(guestPrefs);
    applyExtendedAppearanceToDocument(guestExt, guestPrefs.accentHex, null);
  };

  // Load tracks whenever selectedPlaylistId changes
  const loadTracks = useCallback(
    async (
      playlistId: string,
      accessToken?: string,
      likedModeOverride?: LikedFilterMode,
      forceRefresh = false
    ) => {
      if (playlistId === '__TEMP_MIX__') {
        const items = tempMixRef.current?.tracks || [];
        setTracksError(null);
        setTrackFilter('');
        setSavedTracks(items);
        setDraftTracks(items);
        return;
      }
      if (playlistId === '__MASTER__') {
        const items = masterSnapshotRef.current?.tracks || [];
        setTracksError(null);
        setTrackFilter('');
        setSavedTracks(items);
        setDraftTracks(items);
        return;
      }
      const tk = accessToken || (await getAccessToken());
      if (!tk) {
        handleAuthExpired();
        return;
      }
      const activeMode = likedModeOverride ?? likedFilterMode;
      setIsLoadingTracks(true);
      setTracksError(null);
      setTrackFilter('');
      try {
        const items = await fetchPlaylistTracks(tk, playlistId, {
          likedFilterMode: activeMode,
          forceRefresh,
        });
        setSavedTracks(items);
        setDraftTracks(items);
        if (playlistId === '__LIKED__') {
          setLikedPlaylist((prev) =>
            prev
              ? {
                  ...prev,
                  itemCount: items.length,
                  description:
                    activeMode === 'music'
                      ? 'Solo canciones marcadas con «Me gusta» en tu cuenta de YouTube y YouTube Music (sin videos normales).'
                      : activeMode === 'flexible'
                      ? 'Modo flexible: incluye música oficial, canales - Topic, OSTs, remixes, covers y videos con letra marcados con «Me gusta».'
                      : 'Todos los videos y canciones marcados con «Me gusta» en tu cuenta de YouTube.',
                }
              : prev
          );
        }
      } catch (err) {
        if (err instanceof YouTubeApiError && err.status === 401) {
          handleAuthExpired();
          return;
        }
        setTracksError(getFriendlyYouTubeError(err).message);
      } finally {
        setIsLoadingTracks(false);
      }
    },
    [handleAuthExpired, likedFilterMode]
  );

  useEffect(() => {
    if (selectedPlaylistId && token) {
      if (skipNextAutoLoadIdRef.current === selectedPlaylistId) {
        skipNextAutoLoadIdRef.current = null;
        return;
      }
      loadTracks(selectedPlaylistId, token);
    } else if (!selectedPlaylistId || !sessionExpired) {
      setSavedTracks([]);
      setDraftTracks([]);
    }
  }, [selectedPlaylistId, token, sessionExpired, loadTracks]);

  useEffect(() => {
    if (
      prevSelectedPlaylistIdRef.current === '__TEMP_MIX__' &&
      selectedPlaylistId !== '__TEMP_MIX__'
    ) {
      setTempMix(null);
    }
    prevSelectedPlaylistIdRef.current = selectedPlaylistId;
  }, [selectedPlaylistId]);

  const masterPlaylist = useMemo<YouTubePlaylist>(() => {
    const count = masterSnapshot?.tracks.length || 0;
    const updatedLabel = masterSnapshot?.updatedAt
      ? new Date(masterSnapshot.updatedAt).toLocaleDateString('es-MX', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
    return {
      id: '__MASTER__',
      title: 'Colección maestra',
      description:
        count > 0
          ? `Reunión local de tus playlists y Tus Me Gusta (modo Flexible). Guardada en este dispositivo${
              updatedLabel ? ` · Última actualización: ${updatedLabel}` : ''
            }.`
          : 'Reúne en una sola lista local todas tus playlists y Tus Me Gusta (modo Flexible). Pulsa «Reconectar / Actualizar» para escanearlas.',
      privacyStatus: 'private',
      itemCount: count,
      thumbnailUrl: masterSnapshot?.tracks[0]?.thumbnailUrl || EMPTY_PLAYLIST_COVER,
      publishedAt: masterSnapshot?.updatedAt || '',
      channelTitle: 'Sonata · Local',
      isSystemMaster: true,
    };
  }, [masterSnapshot]);

  const handleRunMasterUpdate = useCallback(
    async (mode: 'merge' | 'replace') => {
      const tk = token || (await getAccessToken());
      if (!tk) {
        setMasterModalOpen(false);
        handleAuthExpired();
        return;
      }

      setIsUpdatingMaster(true);
      setMasterProgressText('Escaneando Tus Me Gusta (modo Flexible)…');
      try {
        const collected: PlaylistTrack[] = [];

        // 1. Always scan Liked tracks in Flexible mode (respects manual exceptions)
        try {
          const likedFlex = await fetchLikedTracks(tk, 'flexible', true);
          collected.push(...likedFlex);
        } catch (err) {
          if (err instanceof YouTubeApiError && err.status === 401) {
            throw err;
          }
        }

        // 2. Scan all user YouTube playlists (+ any imported external playlists)
        const targetLists = [...playlists];
        for (const ext of importedPlaylists) {
          if (!targetLists.some((p) => p.id === ext.id)) {
            targetLists.push(ext);
          }
        }

        for (let i = 0; i < targetLists.length; i++) {
          const pl = targetLists[i];
          setMasterProgressText(
            `Escaneando «${pl.title}» (${i + 1} de ${targetLists.length})…`
          );
          try {
            const items = await fetchPlaylistTracks(tk, pl.id, {
              forceRefresh: true,
            });
            collected.push(...items);
          } catch (err) {
            if (err instanceof YouTubeApiError && err.status === 401) {
              throw err;
            }
          }
        }

        const existing = masterSnapshotRef.current?.tracks || [];
        const { tracks: mergedTracks, addedCount } = mergeTracksIntoMaster(
          existing,
          collected,
          mode
        );

        const nextSnapshot: MasterCollectionSnapshot = {
          userId: user?.uid || 'guest',
          tracks: mergedTracks,
          updatedAt: new Date().toISOString(),
          sourcePlaylistsCount: targetLists.length,
        };

        await saveMasterCollection(user?.uid || null, nextSnapshot);
        setMasterSnapshot(nextSnapshot);
        masterSnapshotRef.current = nextSnapshot;

        if (selectedPlaylistId === '__MASTER__') {
          setSavedTracks(mergedTracks);
          setDraftTracks(mergedTracks);
        } else {
          skipNextAutoLoadIdRef.current = '__MASTER__';
          setSelectedPlaylistId('__MASTER__');
          setSavedTracks(mergedTracks);
          setDraftTracks(mergedTracks);
          setActiveTab('library');
        }

        setMasterModalOpen(false);
        showToast(
          'info',
          mode === 'merge'
            ? `Colección actualizada: ${addedCount} canciones nuevas añadidas (${mergedTracks.length} en total).`
            : `Colección reemplazada: ${mergedTracks.length} canciones únicas guardadas en local.`
        );
      } catch (err) {
        if (err instanceof YouTubeApiError && err.status === 401) {
          setMasterModalOpen(false);
          handleAuthExpired();
          return;
        }
        showToast('error', getFriendlyYouTubeError(err).message);
      } finally {
        setIsUpdatingMaster(false);
        setMasterProgressText(null);
      }
    },
    [token, playlists, importedPlaylists, user?.uid, selectedPlaylistId, handleAuthExpired, showToast]
  );

  const allSidebarPlaylists = useMemo(() => {
    const combined: YouTubePlaylist[] = [];
    if (tempMix) combined.push(tempMix.playlist);
    combined.push(masterPlaylist);
    if (likedPlaylist) combined.push(likedPlaylist);
    combined.push(...playlists);
    for (const ext of importedPlaylists) {
      if (!combined.some((p) => p.id === ext.id)) {
        combined.push(ext);
      }
    }
    return combined;
  }, [tempMix, masterPlaylist, likedPlaylist, playlists, importedPlaylists]);

  const selectedPlaylist = useMemo(
    () =>
      allSidebarPlaylists.find((p) => p.id === selectedPlaylistId) || null,
    [allSidebarPlaylists, selectedPlaylistId]
  );

  const isSelectedPlaylistEditable = Boolean(
    selectedPlaylist &&
      !selectedPlaylist.isSystemLikes &&
      !selectedPlaylist.isSystemMaster &&
      !selectedPlaylist.isExternal &&
      !selectedPlaylist.isTempMix
  );

  const filteredPlaylists = useMemo(() => {
    const q = playlistFilter.trim().toLowerCase();
    if (!q) return allSidebarPlaylists;
    return allSidebarPlaylists.filter((p) =>
      p.title.toLowerCase().includes(q)
    );
  }, [allSidebarPlaylists, playlistFilter]);

  const duplicateScan = useMemo(
    () => findDuplicateTracks(draftTracks),
    [draftTracks]
  );

  const unavailableInCurrentCount = useMemo(
    () =>
      draftTracks.filter(
        (t) => t.isUnavailable || Boolean(t.videoId && unavailableMap[t.videoId])
      ).length,
    [draftTracks, unavailableMap]
  );

  // Listen to live listening-stats updates so "Más escuchadas" stays fresh
  useEffect(() => {
    const onStats = () => setPlayCountVersion((v) => v + 1);
    window.addEventListener('sonata-stats-updated', onStats);
    return () => window.removeEventListener('sonata-stats-updated', onStats);
  }, []);

  const playCountMap = useMemo(
    () => getTrackPlayCountMap(),
    [playCountVersion]
  );

  const getPlaysForTrack = useCallback(
    (t: PlaylistTrack): number => {
      if (t.videoId) {
        const byVid = playCountMap.get(`vid:${t.videoId}`);
        if (byVid) return byVid;
      }
      const cleanArtist = (t.artist || '')
        .trim()
        .toLowerCase()
        .replace(/\s*-\s*topic$/i, '')
        .replace(/\bvevo\b/gi, '')
        .replace(/\s+/g, ' ');
      const key = `${(t.title || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')}__${cleanArtist}`;
      return playCountMap.get(key) || 0;
    },
    [playCountMap]
  );

  const filteredTracks = useMemo(() => {
    let list = draftTracks;

    // Master Collection smart filters (0 quota)
    if (selectedPlaylist?.isSystemMaster) {
      if (masterSmartFilter === 'most_played') {
        list = list.filter((t) => getPlaysForTrack(t) > 0);
      } else if (masterSmartFilter === 'short') {
        list = list.filter(
          (t) => t.durationSeconds > 0 && t.durationSeconds < 180
        );
      } else if (masterSmartFilter === 'long') {
        list = list.filter((t) => t.durationSeconds >= 300);
      } else if (masterSmartFilter === 'duplicates') {
        const dupSigs = new Set(
          duplicateScan.duplicateGroups.map((g) => g.signature)
        );
        list = list.filter(
          (t) =>
            duplicateScan.duplicateIds.has(t.id) ||
            dupSigs.has(normalizeTrackSignature(t.title, t.artist)) ||
            (t.videoId && dupSigs.has(`video:${t.videoId}`))
        );
      } else if (masterSmartFilter === 'unavailable') {
        list = list.filter(
          (t) =>
            t.isUnavailable || Boolean(t.videoId && unavailableMap[t.videoId])
        );
      }
    }

    const q = trackFilter.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q)
      );
    }

    // Client-side view sort for read-only / master lists (never changes YouTube order)
    if (!isSelectedPlaylistEditable && viewSort !== 'original') {
      const sorted = [...list];
      if (viewSort === 'title') {
        sorted.sort((a, b) => a.title.localeCompare(b.title, 'es'));
      } else if (viewSort === 'artist') {
        sorted.sort(
          (a, b) =>
            a.artist.localeCompare(b.artist, 'es') ||
            a.title.localeCompare(b.title, 'es')
        );
      } else if (viewSort === 'duration') {
        sorted.sort(
          (a, b) => (a.durationSeconds || 0) - (b.durationSeconds || 0)
        );
      } else if (viewSort === 'plays') {
        sorted.sort((a, b) => getPlaysForTrack(b) - getPlaysForTrack(a));
      }
      return sorted;
    }

    if (
      selectedPlaylist?.isSystemMaster &&
      masterSmartFilter === 'most_played'
    ) {
      return [...list].sort(
        (a, b) => getPlaysForTrack(b) - getPlaysForTrack(a)
      );
    }

    return list;
  }, [
    draftTracks,
    trackFilter,
    selectedPlaylist?.isSystemMaster,
    masterSmartFilter,
    duplicateScan,
    unavailableMap,
    isSelectedPlaylistEditable,
    viewSort,
    getPlaysForTrack,
  ]);

  // Reset progressive render window when switching list/filter/sort
  useEffect(() => {
    setVisibleTrackLimit(80);
  }, [selectedPlaylistId, trackFilter, masterSmartFilter, viewSort]);

  // Reset view sort & smart filter when switching playlists
  useEffect(() => {
    setViewSort('original');
    setMasterSmartFilter('all');
  }, [selectedPlaylistId]);

  // Auto-load next batch when scrolling near the end of long playlists
  useEffect(() => {
    const el = loadMoreSentinelRef.current;
    if (!el || filteredTracks.length <= visibleTrackLimit) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleTrackLimit((prev) => prev + 80);
        }
      },
      { rootMargin: '240px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [filteredTracks.length, visibleTrackLimit]);

  const handleCleanMasterDuplicates = useCallback(async () => {
    if (!selectedPlaylist?.isSystemMaster || duplicateScan.totalExtras === 0) {
      return;
    }
    const cleaned = draftTracks
      .filter((t) => !duplicateScan.duplicateIds.has(t.id))
      .map((t, idx) => ({ ...t, position: idx }));
    const nextSnap: MasterCollectionSnapshot = {
      userId: user?.uid || 'guest',
      tracks: cleaned,
      updatedAt: new Date().toISOString(),
      sourcePlaylistsCount: masterSnapshotRef.current?.sourcePlaylistsCount || 0,
    };
    await saveMasterCollection(user?.uid || null, nextSnap);
    setMasterSnapshot(nextSnap);
    masterSnapshotRef.current = nextSnap;
    setSavedTracks(cleaned);
    setDraftTracks(cleaned);
    setMasterSmartFilter('all');
    showToast(
      'info',
      `Se eliminaron ${duplicateScan.totalExtras} canciones duplicadas de tu Colección maestra.`
    );
  }, [
    selectedPlaylist?.isSystemMaster,
    duplicateScan,
    draftTracks,
    user?.uid,
    showToast,
  ]);

  const handleCleanMasterUnavailable = useCallback(async () => {
    if (!selectedPlaylist?.isSystemMaster) return;
    const cleaned = draftTracks
      .filter(
        (t) =>
          !t.isUnavailable && !(t.videoId && unavailableMap[t.videoId])
      )
      .map((t, idx) => ({ ...t, position: idx }));
    const removed = draftTracks.length - cleaned.length;
    if (removed === 0) return;
    const nextSnap: MasterCollectionSnapshot = {
      userId: user?.uid || 'guest',
      tracks: cleaned,
      updatedAt: new Date().toISOString(),
      sourcePlaylistsCount: masterSnapshotRef.current?.sourcePlaylistsCount || 0,
    };
    await saveMasterCollection(user?.uid || null, nextSnap);
    setMasterSnapshot(nextSnap);
    masterSnapshotRef.current = nextSnap;
    setSavedTracks(cleaned);
    setDraftTracks(cleaned);
    setMasterSmartFilter('all');
    showToast(
      'info',
      `Se quitaron ${removed} videos no disponibles o restringidos de tu Colección maestra.`
    );
  }, [
    selectedPlaylist?.isSystemMaster,
    draftTracks,
    unavailableMap,
    user?.uid,
    showToast,
  ]);

  const orderChangesCount = useMemo(
    () =>
      isSelectedPlaylistEditable
        ? countOrderChanges(savedTracks, draftTracks)
        : 0,
    [isSelectedPlaylistEditable, savedTracks, draftTracks]
  );

  const totalPlaylistSeconds = useMemo(
    () => draftTracks.reduce((acc, t) => acc + (t.durationSeconds || 0), 0),
    [draftTracks]
  );

  // Session queue helpers (100% local, 0 YouTube quota)
  const getTrackSessionKey = (t: PlayableTrack) => `${t.id}::${t.videoId}`;
  const shuffleArray = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  // Playback handlers
  const playTrackFromList = (track: PlayableTrack, list?: PlayableTrack[]) => {
    if (
      currentTrack?.videoId === track.videoId &&
      currentTrack?.id === track.id
    ) {
      setIsPlaying((p) => !p);
      return;
    }
    if (list && list.length > 0) {
      const playable = list.filter((t) => Boolean(t.videoId));
      originalQueueRef.current = playable;
      setOriginalQueueVersion((v) => v + 1);
      playedKeysRef.current = new Set([getTrackSessionKey(track)]);
      if (shufflePlay && playable.length > 1) {
        const rest = playable.filter(
          (t) => getTrackSessionKey(t) !== getTrackSessionKey(track)
        );
        setQueue([track, ...shuffleArray(rest)]);
      } else {
        setQueue(playable);
      }
    } else {
      playedKeysRef.current.add(getTrackSessionKey(track));
    }
    setCurrentTrack(track);
    setIsPlaying(true);
  };

  const handlePlayPlaylist = () => {
    const playable = draftTracks.filter((t) => !t.isUnavailable && t.videoId);
    if (playable.length === 0) {
      showToast('error', 'Esta playlist no tiene canciones reproducibles.');
      return;
    }
    const isCurrentInPlaylist =
      currentTrack && playable.some((t) => t.id === currentTrack.id);
    if (isCurrentInPlaylist) {
      setIsPlaying((p) => !p);
      return;
    }
    originalQueueRef.current = playable;
    setOriginalQueueVersion((v) => v + 1);
    if (shufflePlay && playable.length > 1) {
      const shuffled = shuffleArray(playable);
      playedKeysRef.current = new Set([getTrackSessionKey(shuffled[0])]);
      setQueue(shuffled);
      setCurrentTrack(shuffled[0]);
    } else {
      playedKeysRef.current = new Set([getTrackSessionKey(playable[0])]);
      setQueue(playable);
      setCurrentTrack(playable[0]);
    }
    setIsPlaying(true);
  };

  const handleShufflePlaylist = async (playlist: YouTubePlaylist) => {
    setActiveTab('library');
    setMobileSidebarOpen(false);
    setShufflePlay(true);

    const startShuffled = (playable: PlayableTrack[]) => {
      originalQueueRef.current = playable;
      setOriginalQueueVersion((v) => v + 1);
      let shuffled = shuffleArray(playable);
      if (
        shuffled.length > 1 &&
        currentTrack &&
        shuffled[0].id === currentTrack.id
      ) {
        const [first, ...rest] = shuffled;
        shuffled = [...rest, first];
      }
      playedKeysRef.current = new Set([getTrackSessionKey(shuffled[0])]);
      setQueue(shuffled);
      setCurrentTrack(shuffled[0]);
      setIsPlaying(true);
    };

    // If this playlist is already loaded in view, is the temp mix, or is the local Master Collection, shuffle immediately
    if (
      playlist.id === '__TEMP_MIX__' ||
      playlist.id === '__MASTER__' ||
      (playlist.id === selectedPlaylistId && !isLoadingTracks && draftTracks.length > 0)
    ) {
      const sourceTracks =
        playlist.id === '__TEMP_MIX__'
          ? tempMixRef.current?.tracks || []
          : playlist.id === '__MASTER__'
          ? masterSnapshotRef.current?.tracks || []
          : draftTracks;
      if (playlist.id === '__TEMP_MIX__' || playlist.id === '__MASTER__') {
        skipNextAutoLoadIdRef.current = playlist.id;
        setSelectedPlaylistId(playlist.id);
        setSavedTracks(sourceTracks);
        setDraftTracks(sourceTracks);
      }
      const playable = sourceTracks.filter((t) => !t.isUnavailable && t.videoId);
      if (playable.length === 0) {
        if (playlist.id === '__MASTER__') {
          setMasterModalOpen(true);
        } else {
          showToast('error', 'Esta playlist no tiene canciones reproducibles.');
        }
        return;
      }
      startShuffled(playable);
      return;
    }

    const tk = token || (await getAccessToken());
    if (!tk) {
      handleAuthExpired();
      return;
    }

    setShufflingPlaylistId(playlist.id);
    setIsLoadingTracks(true);
    setTracksError(null);
    setTrackFilter('');
    skipNextAutoLoadIdRef.current = playlist.id;
    setSelectedPlaylistId(playlist.id);

    try {
      const items = await fetchPlaylistTracks(tk, playlist.id, {
        likedFilterMode,
      });
      setSavedTracks(items);
      setDraftTracks(items);
      const playable = items.filter((t) => !t.isUnavailable && t.videoId);
      if (playable.length === 0) {
        showToast('error', 'Esta playlist no tiene canciones reproducibles.');
        return;
      }
      startShuffled(playable);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        handleAuthExpired();
        return;
      }
      const msg = getFriendlyYouTubeError(err).message;
      setTracksError(msg);
      showToast('error', msg);
    } finally {
      setIsLoadingTracks(false);
      setShufflingPlaylistId(null);
    }
  };

  // Auto-open and optionally shuffle a playlist requested via QR / NFC URL hash
  useEffect(() => {
    const pending = pendingQrPlaylistRef.current;
    if (!pending) return;
    const found = allSidebarPlaylists.find((p) => p.id === pending.id);
    if (!found) return;
    pendingQrPlaylistRef.current = null;
    setActiveTab('library');
    setSelectedPlaylistId(found.id);
    if (pending.shuffle) {
      void handleShufflePlaylist(found);
      showToast('info', `Reproduciendo «${found.title}» desde QR / NFC.`);
    } else {
      showToast('info', `Lista «${found.title}» abierta desde QR / NFC.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSidebarPlaylists]);

  const currentQueueIndex = useMemo(() => {
    if (!currentTrack) return -1;
    return queue.findIndex(
      (q) => q.id === currentTrack.id && q.videoId === currentTrack.videoId
    );
  }, [queue, currentTrack]);

  // Track every song played in this session so shuffle never repeats until full cycle finishes
  useEffect(() => {
    if (currentTrack) {
      playedKeysRef.current.add(getTrackSessionKey(currentTrack));
    }
  }, [currentTrack]);

  const canRestoreOriginalQueue = useMemo(() => {
    const orig = originalQueueRef.current;
    if (orig.length === 0 || queue.length === 0) return false;
    if (orig.length !== queue.length) return true;
    for (let i = 0; i < orig.length; i++) {
      if (
        orig[i].id !== queue[i].id ||
        orig[i].videoId !== queue[i].videoId
      ) {
        return true;
      }
    }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, originalQueueVersion]);

  const handleToggleShuffle = useCallback(() => {
    setShufflePlay((prevShuffle) => {
      const nextShuffle = !prevShuffle;
      const cur = currentTrackRef.current;
      if (queue.length > 1 && cur) {
        if (nextShuffle) {
          if (originalQueueRef.current.length === 0) {
            originalQueueRef.current = queue;
            setOriginalQueueVersion((v) => v + 1);
          }
          const curKey = getTrackSessionKey(cur);
          const idx = queue.findIndex((q) => getTrackSessionKey(q) === curKey);
          const alreadyPlayedBefore =
            idx > 0
              ? queue
                  .slice(0, idx)
                  .filter((q) => playedKeysRef.current.has(getTrackSessionKey(q)))
              : [];
          const playedSet = new Set(alreadyPlayedBefore.map(getTrackSessionKey));
          const remaining = queue.filter((q) => {
            const k = getTrackSessionKey(q);
            return k !== curKey && !playedSet.has(k);
          });
          const shuffledRemaining = shuffleArray(remaining);
          setQueue([...alreadyPlayedBefore, cur, ...shuffledRemaining]);
          showToast(
            'info',
            'Aleatorio real activado: sin repetir canciones hasta terminar la lista.'
          );
        } else if (originalQueueRef.current.length > 0) {
          setQueue(originalQueueRef.current);
          showToast('info', 'Orden original de la lista restaurado en la cola.');
        }
      }
      return nextShuffle;
    });
  }, [queue, showToast]);

  const handleNextTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (currentQueueIndex < queue.length - 1) {
      const next = queue[currentQueueIndex + 1];
      playedKeysRef.current.add(getTrackSessionKey(next));
      setCurrentTrack(next);
      setIsPlaying(true);
    } else if (repeatMode === 'all') {
      if (shufflePlay && queue.length > 1) {
        const lastKey = currentTrack ? getTrackSessionKey(currentTrack) : '';
        let nextCycle = shuffleArray(queue);
        if (getTrackSessionKey(nextCycle[0]) === lastKey) {
          const [first, ...rest] = nextCycle;
          nextCycle = [...rest, first];
        }
        playedKeysRef.current = new Set([getTrackSessionKey(nextCycle[0])]);
        setQueue(nextCycle);
        setCurrentTrack(nextCycle[0]);
        setIsPlaying(true);
        showToast(
          'info',
          'Lista completa escuchada: nueva mezcla sin repeticiones.'
        );
      } else {
        playedKeysRef.current = new Set([getTrackSessionKey(queue[0])]);
        setCurrentTrack(queue[0]);
        setIsPlaying(true);
      }
    } else if (autoQueueEnabled) {
      const existingIds = new Set(
        queue.map((item) => item.videoId).filter(Boolean)
      );
      const pool = getCachedAutoQueuePool().filter(
        (t) => t.videoId && !existingIds.has(t.videoId)
      );
      if (pool.length > 0) {
        const artistKey = (currentTrack?.artist || '').toLowerCase();
        const sameArtist = artistKey
          ? pool.filter((t) =>
              (t.artist || '').toLowerCase().includes(artistKey)
            )
          : [];
        const others = pool.filter((t) => !sameArtist.includes(t));
        const shuffledOthers = shuffleArray(others);
        const picks = [...sameArtist, ...shuffledOthers].slice(0, 5);
        if (picks.length > 0) {
          playedKeysRef.current.add(getTrackSessionKey(picks[0]));
          setQueue((prev) => [...prev, ...picks]);
          setCurrentTrack(picks[0]);
          setIsPlaying(true);
          showToast(
            'info',
            `Auto-continuación: se añadieron ${picks.length} canciones.`
          );
          return;
        }
      }
      setIsPlaying(false);
    } else {
      setIsPlaying(false);
    }
  }, [
    queue,
    shufflePlay,
    currentQueueIndex,
    repeatMode,
    autoQueueEnabled,
    currentTrack,
    showToast,
  ]);

  const handlePreviousTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (currentQueueIndex > 0) {
      setCurrentTrack(queue[currentQueueIndex - 1]);
      setIsPlaying(true);
    } else if (repeatMode === 'all') {
      setCurrentTrack(queue[queue.length - 1]);
      setIsPlaying(true);
    }
  }, [queue, currentQueueIndex, repeatMode]);

  // Optional Shake-to-Shuffle via DeviceMotionEvent (mobile)
  useEffect(() => {
    if (!mobilePrefs.shakeToShuffle || typeof window === 'undefined') return;
    let lastShakeAt = 0;
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const magnitude = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      const now = Date.now();
      if (magnitude > 23 && now - lastShakeAt > 1600) {
        if (!currentTrackRef.current) return;
        lastShakeAt = now;
        triggerHaptic(18);
        handleNextTrack();
        showToast('info', 'Siguiente canción (agitaste el teléfono).');
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [mobilePrefs.shakeToShuffle, handleNextTrack, showToast]);

  // Global keyboard shortcuts (Space, ArrowLeft/Right, N/P, M, L, Q)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (!currentTrackRef.current) return;

      const dispatchCmd = (detail: {
        type: 'toggleMute' | 'seekBy' | 'toggleLyrics' | 'toggleQueue' | 'togglePlay';
        delta?: number;
      }) => {
        window.dispatchEvent(
          new CustomEvent('sonata-player-cmd', { detail })
        );
      };

      if (e.code === 'Space') {
        if (activeTab === 'studio') return;
        e.preventDefault();
        dispatchCmd({ type: 'togglePlay' });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) handleNextTrack();
        else dispatchCmd({ type: 'seekBy', delta: 5 });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) handlePreviousTrack();
        else dispatchCmd({ type: 'seekBy', delta: -5 });
      } else if (e.key === 'n' || e.key === 'N') {
        handleNextTrack();
      } else if (e.key === 'p' || e.key === 'P') {
        handlePreviousTrack();
      } else if (e.key === 'm' || e.key === 'M') {
        dispatchCmd({ type: 'toggleMute' });
      } else if (e.key === 'l' || e.key === 'L') {
        dispatchCmd({ type: 'toggleLyrics' });
      } else if (e.key === 'q' || e.key === 'Q') {
        dispatchCmd({ type: 'toggleQueue' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNextTrack, handlePreviousTrack, activeTab]);

  const handleTrackEnded = useCallback(() => {
    handleNextTrack();
  }, [handleNextTrack]);

  const handleExecuteAssistantAction = useCallback(
    (action: AssistantAction) => {
      switch (action.type) {
        case 'play':
          setIsPlaying(true);
          break;
        case 'pause':
          setIsPlaying(false);
          break;
        case 'toggle_play':
          setIsPlaying((p) => !p);
          break;
        case 'next':
          handleNextTrack();
          break;
        case 'previous':
          handlePreviousTrack();
          break;
        case 'toggle_shuffle':
          handleToggleShuffle();
          break;
        case 'toggle_mute':
          window.dispatchEvent(
            new CustomEvent('sonata-player-cmd', {
              detail: { type: 'toggleMute' },
            })
          );
          break;
        case 'toggle_karaoke':
          setKaraokeMode((v) => !v);
          break;
        case 'open_tab':
          if (
            action.value === 'home' ||
            action.value === 'library' ||
            action.value === 'local' ||
            action.value === 'studio'
          ) {
            setActiveTab(action.value);
          }
          break;
        case 'open_playlist':
          if (action.value) {
            const match = allSidebarPlaylists.find(
              (p) => p.id === action.value
            );
            if (match) {
              setActiveTab('library');
              setSelectedPlaylistId(match.id);
            }
          }
          break;
        case 'shuffle_playlist':
          if (action.value) {
            const match = allSidebarPlaylists.find(
              (p) => p.id === action.value
            );
            if (match) {
              setActiveTab('library');
              setSelectedPlaylistId(match.id);
              void handleShufflePlaylist(match);
            }
          }
          break;
        case 'open_mode':
          if (action.value === 'gaming') {
            setDriveModeOpen(false);
            setZenOpen(false);
            setGamingModeOpen(true);
          } else if (action.value === 'drive') {
            setGamingModeOpen(false);
            setZenOpen(false);
            setDriveModeOpen(true);
          } else if (action.value === 'zen') {
            setGamingModeOpen(false);
            setDriveModeOpen(false);
            setZenOpen(true);
          }
          break;
        case 'close_modes':
          setGamingModeOpen(false);
          setDriveModeOpen(false);
          setZenOpen(false);
          setAssistantDrawerOpen(false);
          break;
        case 'set_eq':
          if (action.value && ASSISTANT_EQ_PRESETS[action.value]) {
            setEqBands(ASSISTANT_EQ_PRESETS[action.value].bands);
          }
          break;
        case 'set_theme': {
          const targetBg = action.value as ExtendedBgMode;
          if (
            targetBg === 'lore_engine' ||
            targetBg === 'oled' ||
            targetBg === 'light' ||
            targetBg === 'preset'
          ) {
            const nextExt: ExtendedAppearance =
              targetBg === 'lore_engine'
                ? {
                    ...extendedAppearance,
                    bgMode: 'lore_engine',
                    secondaryHex: LORE_ENGINE_PALETTE.secondaryHex,
                    gradientAccent: true,
                    activeSavedThemeId: null,
                  }
                : {
                    ...extendedAppearance,
                    bgMode: targetBg,
                    activeSavedThemeId: null,
                  };
            handleChangeExtendedAppearance(nextExt);
            if (targetBg === 'lore_engine') {
              const nextPrefs: UserPreferences = {
                ...userPrefs,
                themeId: 'custom',
                accentHex: LORE_ENGINE_PALETTE.accentHex,
              };
              setUserPrefs(nextPrefs);
              saveLocalPreferences(user?.uid || null, nextPrefs);
            }
          }
          break;
        }
        case 'set_sleep_timer':
          if (typeof action.minutes === 'number') {
            if (action.minutes <= 0) {
              setSleepMode('off');
              setSleepRemainingSec(0);
            } else {
              setSleepMode('timer');
              setSleepRemainingSec(action.minutes * 60);
            }
          }
          break;
        default:
          break;
      }
    },
    [
      allSidebarPlaylists,
      extendedAppearance,
      handleChangeExtendedAppearance,
      handleNextTrack,
      handlePreviousTrack,
      handleShufflePlaylist,
      handleToggleShuffle,
      user?.uid,
      userPrefs,
    ]
  );

  // Persist active session for exact resume across reloads
  useEffect(() => {
    if (!currentTrack || queue.length === 0) return;
    if (currentTrack.source === 'local') return;
    saveResumeSession({
      queue,
      currentIndex: currentQueueIndex >= 0 ? currentQueueIndex : 0,
      currentTime: 0,
      shuffle: shufflePlay,
      repeatMode,
    });
    if (pendingResumeSession) {
      setPendingResumeSession(null);
    }
  }, [
    queue,
    currentQueueIndex,
    currentTrack,
    shufflePlay,
    repeatMode,
    pendingResumeSession,
  ]);

  const handleResumeSavedSession = useCallback(() => {
    if (!pendingResumeSession || pendingResumeSession.queue.length === 0) return;
    const saved = pendingResumeSession;
    const targetTrack = saved.queue[saved.currentIndex] || saved.queue[0];
    setPendingResumeSession(null);
    originalQueueRef.current = saved.queue;
    setOriginalQueueVersion((v) => v + 1);
    setShufflePlay(saved.shuffle);
    setRepeatMode(saved.repeatMode);
    setQueue(saved.queue);
    playedKeysRef.current = new Set([getTrackSessionKey(targetTrack)]);
    setCurrentTrack(targetTrack);
    setIsPlaying(true);
    if (saved.currentTime > 2) {
      window.dispatchEvent(
        new CustomEvent('sonata-player-cmd', {
          detail: { type: 'seekTo', seconds: saved.currentTime },
        })
      );
    }
    showToast(
      'info',
      `Reanudando «${targetTrack.title}» desde ${formatSeconds(saved.currentTime)}.`
    );
  }, [pendingResumeSession, showToast]);

  const handleDismissSavedSession = useCallback(() => {
    setPendingResumeSession(null);
    clearResumeSession();
  }, []);

  // Queue interactive manipulation handlers
  const handleAddToQueue = useCallback(
    (track: PlayableTrack) => {
      if (!currentTrackRef.current) {
        setQueue([track]);
        setCurrentTrack(track);
        setIsPlaying(true);
        showToast('info', `Reproduciendo «${track.title}».`);
        return;
      }
      setQueue((prev) => {
        if (prev.length === 0) {
          return [currentTrackRef.current!, track];
        }
        const exists = prev.some(
          (item) => item.id === track.id && item.videoId === track.videoId
        );
        if (exists) {
          return prev;
        }
        return [...prev, track];
      });
      showToast('info', `«${track.title}» añadida a la cola.`);
    },
    [showToast]
  );

  const handleSelectQueueTrack = useCallback((track: PlayableTrack) => {
    setCurrentTrack(track);
    setIsPlaying(true);
  }, []);

  const handleMoveQueueTrack = useCallback(
    (fromIndex: number, toIndex: number) => {
      setQueue((prev) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= prev.length ||
          toIndex >= prev.length ||
          fromIndex === toIndex
        ) {
          return prev;
        }
        const copy = [...prev];
        const [moved] = copy.splice(fromIndex, 1);
        copy.splice(toIndex, 0, moved);
        return copy;
      });
    },
    []
  );

  const handleRemoveQueueTrack = useCallback(
    (index: number) => {
      setQueue((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        const removed = prev[index];
        const next = prev.filter((_, i) => i !== index);
        if (
          currentTrackRef.current &&
          removed.id === currentTrackRef.current.id &&
          removed.videoId === currentTrackRef.current.videoId
        ) {
          if (next.length > 0) {
            const replacement = next[Math.min(index, next.length - 1)];
            setCurrentTrack(replacement);
          } else {
            setCurrentTrack(null);
            setIsPlaying(false);
          }
        }
        return next;
      });
    },
    []
  );

  const handleClearUpcomingQueue = useCallback(() => {
    setQueue((prev) => {
      const cur = currentTrackRef.current;
      if (!cur) return [];
      const curIdx = prev.findIndex(
        (t) => t.id === cur.id && t.videoId === cur.videoId
      );
      if (curIdx >= 0) {
        return prev.slice(0, curIdx + 1);
      }
      return [cur];
    });
    showToast('info', 'Siguientes canciones limpiadas.');
  }, [showToast]);

  const handleShuffleUpcomingQueue = useCallback(() => {
    setQueue((prev) => {
      const cur = currentTrackRef.current;
      if (!cur) return shuffleArray(prev);
      const curIdx = prev.findIndex(
        (t) => t.id === cur.id && t.videoId === cur.videoId
      );
      if (curIdx < 0 || curIdx >= prev.length - 1) return prev;
      const head = prev.slice(0, curIdx + 1);
      const tail = shuffleArray(prev.slice(curIdx + 1));
      return [...head, ...tail];
    });
    showToast('info', 'Siguientes canciones mezcladas sin tocar las ya escuchadas.');
  }, [showToast]);

  const handleRestoreOriginalQueue = useCallback(() => {
    if (originalQueueRef.current.length === 0) return;
    setQueue(originalQueueRef.current);
    showToast('info', 'Orden original restaurado solo en Sonata.');
  }, [showToast]);

  // Reordering helpers (draft state)
  const moveTrack = (fromIdx: number, toIdx: number) => {
    if (
      !isSelectedPlaylistEditable ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= draftTracks.length ||
      toIdx >= draftTracks.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    setDraftTracks((prev) => {
      const next = [...prev];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      return next;
    });
  };

  const applyQuickSort = (
    criterion: 'title' | 'artist' | 'duration' | 'reverse' | 'shuffle'
  ) => {
    if (!isSelectedPlaylistEditable) return;
    setDraftTracks((prev) => {
      const next = [...prev];
      if (criterion === 'title') {
        next.sort((a, b) =>
          a.title.localeCompare(b.title, 'es', { sensitivity: 'base' })
        );
      } else if (criterion === 'artist') {
        next.sort((a, b) =>
          a.artist.localeCompare(b.artist, 'es', { sensitivity: 'base' })
        );
      } else if (criterion === 'duration') {
        next.sort((a, b) => a.durationSeconds - b.durationSeconds);
      } else if (criterion === 'reverse') {
        next.reverse();
      } else if (criterion === 'shuffle') {
        for (let i = next.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [next[i], next[j]] = [next[j], next[i]];
        }
      }
      return next;
    });
  };

  // Persist playlist reorder to YouTube after user confirmation
  const handleConfirmSaveOrder = async () => {
    if (!selectedPlaylist || !token) return;
    setIsSavingOrder(true);
    setSaveOrderProgress({ completed: 0, total: orderChangesCount });
    try {
      await savePlaylistOrder(
        token,
        selectedPlaylist.id,
        savedTracks,
        draftTracks,
        (completed, total) => setSaveOrderProgress({ completed, total })
      );
      setConfirmSaveOrderOpen(false);
      showToast('info', 'Orden de la playlist guardado en YouTube.');
      invalidatePlaylistCache(selectedPlaylist.id);
      await loadTracks(selectedPlaylist.id, token, undefined, true);
      await loadLibrary(token, selectedPlaylist.id);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setConfirmSaveOrderOpen(false);
        handleAuthExpired();
        return;
      }
      showToast('error', getFriendlyYouTubeError(err).message);
    } finally {
      setIsSavingOrder(false);
      setSaveOrderProgress(null);
    }
  };

  // Clone read-only playlist (Likes / Imported) or save Temporary Mix into user's playlists
  const handleConfirmClonePlaylist = async () => {
    if (!selectedPlaylist || !token) return;
    const playable = draftTracks.filter((t) => !t.isUnavailable && t.videoId);
    if (playable.length === 0) return;

    const isSavingTempMix = Boolean(selectedPlaylist.isTempMix);
    const targetTitle = isSavingTempMix
      ? selectedPlaylist.title
      : `${selectedPlaylist.title} (Copia)`;
    const targetDescription = isSavingTempMix
      ? `Mix generado desde Sonata según tus gustos.`
      : selectedPlaylist.description ||
        'Playlist guardada desde Sonata para escuchar y ordenar.';

    setIsCloningPlaylist(true);
    setCloneProgress({ completed: 0, total: playable.length });
    try {
      const created = await createPlaylist(
        token,
        targetTitle,
        targetDescription,
        'private'
      );
      for (let i = 0; i < playable.length; i++) {
        await addTrackToPlaylist(token, created.id, playable[i].videoId);
        setCloneProgress({ completed: i + 1, total: playable.length });
      }
      setConfirmCloneOpen(false);
      if (isSavingTempMix) {
        setTempMix(null);
        showToast(
          'info',
          `Playlist «${created.title}» guardada en tu cuenta de YouTube.`
        );
      } else {
        showToast('info', `Playlist «${created.title}» creada y lista para ordenar.`);
      }
      await loadLibrary(token, created.id);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setConfirmCloneOpen(false);
        handleAuthExpired();
        return;
      }
      showToast('error', getFriendlyYouTubeError(err).message);
    } finally {
      setIsCloningPlaylist(false);
      setCloneProgress(null);
    }
  };

  // Create or edit playlist
  const handlePlaylistModalSubmit = async (values: {
    title: string;
    description: string;
    privacyStatus: PrivacyStatus;
  }) => {
    if (!token) return;
    setIsSavingPlaylistMeta(true);
    setPlaylistModalError(null);
    try {
      if (playlistModal.mode === 'create') {
        const created = await createPlaylist(
          token,
          values.title,
          values.description,
          values.privacyStatus
        );
        setPlaylistModal({ open: false, mode: 'create' });
        setActiveTab('library');
        await loadLibrary(token, created.id);
        showToast('info', `Playlist «${created.title}» creada en YouTube.`);
      } else if (selectedPlaylist) {
        await updatePlaylistDetails(
          token,
          selectedPlaylist.id,
          values.title,
          values.description,
          values.privacyStatus
        );
        setPlaylistModal({ open: false, mode: 'edit' });
        await loadLibrary(token, selectedPlaylist.id);
        showToast('info', 'Detalles de la playlist actualizados.');
      }
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setPlaylistModal({ open: false, mode: 'create' });
        handleAuthExpired();
        return;
      }
      setPlaylistModalError(getFriendlyYouTubeError(err).message);
    } finally {
      setIsSavingPlaylistMeta(false);
    }
  };

  // Import external playlist by URL/ID
  const handleImportPlaylist = async (urlOrId: string) => {
    if (!token) return;
    setIsImportingPlaylist(true);
    setImportError(null);
    try {
      const pl = await fetchPlaylistById(token, urlOrId);
      const isOwned = playlists.some((p) => p.id === pl.id);
      if (!isOwned) {
        setImportedPlaylists((prev) =>
          prev.some((p) => p.id === pl.id) ? prev : [pl, ...prev]
        );
      }
      setImportModalOpen(false);
      setActiveTab('library');
      setSelectedPlaylistId(pl.id);
      showToast('info', `Playlist «${pl.title}» cargada.`);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setImportModalOpen(false);
        handleAuthExpired();
        return;
      }
      setImportError(getFriendlyYouTubeError(err).message);
    } finally {
      setIsImportingPlaylist(false);
    }
  };

  // Delete playlist after confirmation
  const handleConfirmDeletePlaylist = async () => {
    if (!selectedPlaylist || !token) return;
    setIsDeletingPlaylist(true);
    const deletedTitle = selectedPlaylist.title;
    try {
      await deletePlaylist(token, selectedPlaylist.id);
      invalidatePlaylistCache(selectedPlaylist.id);
      setConfirmDeletePlaylistOpen(false);
      setSelectedPlaylistId(null);
      await loadLibrary(token);
      showToast('info', `Playlist «${deletedTitle}» eliminada.`);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setConfirmDeletePlaylistOpen(false);
        handleAuthExpired();
        return;
      }
      showToast('error', getFriendlyYouTubeError(err).message);
    } finally {
      setIsDeletingPlaylist(false);
    }
  };

  // Remove single track after confirmation
  const handleConfirmRemoveTrack = async () => {
    if (!trackToRemove || !selectedPlaylist || !token) return;
    setIsRemovingTrack(true);
    try {
      await removeTrackFromPlaylist(token, trackToRemove.id);
      invalidatePlaylistCache(selectedPlaylist.id);
      setTrackToRemove(null);
      showToast('info', 'Canción quitada de la playlist.');
      await loadTracks(selectedPlaylist.id, token, undefined, true);
      await loadLibrary(token, selectedPlaylist.id);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setTrackToRemove(null);
        handleAuthExpired();
        return;
      }
      showToast('error', getFriendlyYouTubeError(err).message);
    } finally {
      setIsRemovingTrack(false);
    }
  };

  const loadRotatedRecommendations = useCallback(
    async (
      categoryOverride?: RecommendationCategory,
      advanceStep = true,
      forceRefresh = false
    ) => {
      if (!token) return;
      const targetCategory = categoryOverride || recCategory;

      if (!forceRefresh) {
        const cached = recCategoryCacheRef.current.get(targetCategory);
        if (cached && cached.tracks.length > 0) {
          setRecError(null);
          setRecommendations(cached.tracks);
          setRecContextLabel(cached.contextLabel);
          return;
        }
      }

      if (advanceStep) {
        rotationStepRef.current += 1;
        try {
          window.sessionStorage.setItem(
            'sonata_rec_step',
            String(rotationStepRef.current)
          );
        } catch {
          // ignore storage unavailability
        }
      }

      setIsLoadingRecommendations(true);
      setRecError(null);
      try {
        const seedArtists = Array.from(
          new Set(
            draftTracks
              .map((t) => t.artist)
              .filter(
                (a) => a && a.toLowerCase() !== 'artista desconocido'
              )
          )
        );
        const { tracks, contextLabel } = await fetchRotatedRecommendations(
          token,
          {
            category: targetCategory,
            rotationStep: rotationStepRef.current,
            seedArtists,
            excludeVideoIds: seenRecIdsRef.current,
          }
        );

        if (seenRecIdsRef.current.size > 120) {
          seenRecIdsRef.current.clear();
        }
        for (const t of tracks) {
          seenRecIdsRef.current.add(t.videoId);
        }

        recCategoryCacheRef.current.set(targetCategory, {
          tracks,
          contextLabel,
        });
        setRecommendations(tracks);
        setRecContextLabel(contextLabel);
      } catch (err) {
        if (err instanceof YouTubeApiError && err.status === 401) {
          handleAuthExpired();
          return;
        }
        setRecError(getFriendlyYouTubeError(err).message);
      } finally {
        setIsLoadingRecommendations(false);
      }
    },
    [token, recCategory, draftTracks, handleAuthExpired]
  );

  // Auto-load Explore recommendations only if not yet loaded in session (0 extra quota when switching tabs)
  useEffect(() => {
    if (
      activeTab === 'explore' &&
      token &&
      !hasExplored &&
      recommendations.length === 0 &&
      !isLoadingRecommendations
    ) {
      loadRotatedRecommendations(recCategory, true, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, token]);

  // Generate temporary taste-based random playlist
  const handleGenerateTempMix = async () => {
    if (!token || isGeneratingTempMix) return;
    setIsGeneratingTempMix(true);
    try {
      const generated = await generateTasteTempPlaylist(token, {
        libraryTracks: draftTracks,
        fallbackPlaylistIds: playlists.map((p) => p.id),
        usedTitles: usedTempMixTitlesRef.current,
      });

      if (generated.tracks.length === 0) {
        showToast(
          'error',
          'No se pudieron obtener canciones para el mix temporal ahora.'
        );
        return;
      }

      setTempMix({
        playlist: generated.playlist,
        tracks: generated.tracks,
      });
      setTracksError(null);
      setTrackFilter('');
      setSavedTracks(generated.tracks);
      setDraftTracks(generated.tracks);
      skipNextAutoLoadIdRef.current = '__TEMP_MIX__';
      setSelectedPlaylistId('__TEMP_MIX__');
      setActiveTab('library');
      showToast(
        'info',
        `Mix temporal «${generated.playlist.title}» listo (${generated.tracks.length} canciones).`
      );
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        handleAuthExpired();
        return;
      }
      showToast('error', getFriendlyYouTubeError(err).message);
    } finally {
      setIsGeneratingTempMix(false);
    }
  };

  // Explore Music search
  const handleExploreSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !exploreQuery.trim()) return;
    setIsExploring(true);
    setHasExplored(true);
    try {
      const items = await searchMusicVideos(
        token,
        exploreQuery,
        exploreMusicOnly
      );
      setExploreResults(items);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        handleAuthExpired();
        return;
      }
      showToast('error', getFriendlyYouTubeError(err).message);
    } finally {
      setIsExploring(false);
    }
  };

  const handleConfirmExploreAdd = async () => {
    if (!pendingExploreAdd || !exploreTargetPlaylistId || !token) return;
    setIsAddingExploreTrack(true);
    try {
      await addTrackToPlaylist(
        token,
        exploreTargetPlaylistId,
        pendingExploreAdd.videoId
      );
      const targetName =
        playlists.find((p) => p.id === exploreTargetPlaylistId)?.title ||
        'la playlist';
      showToast(
        'info',
        `«${pendingExploreAdd.title}» añadida a ${targetName}.`
      );
      setPendingExploreAdd(null);
      invalidatePlaylistCache(exploreTargetPlaylistId);
      if (selectedPlaylistId === exploreTargetPlaylistId) {
        await loadTracks(exploreTargetPlaylistId, token, undefined, true);
      }
      await loadLibrary(token, selectedPlaylistId || undefined);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setPendingExploreAdd(null);
        handleAuthExpired();
        return;
      }
      showToast('error', getFriendlyYouTubeError(err).message);
    } finally {
      setIsAddingExploreTrack(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#09090B] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#9898A6]">
          <Disc3 className="h-5 w-5 animate-spin text-[#FF3B4E]" />
          <span>Cargando biblioteca…</span>
        </div>
      </div>
    );
  }

  if ((needsAuth || (!token && !sessionExpired)) && !offlineMode) {
    return (
      <SignInView
        isLoggingIn={isLoggingIn}
        error={authError}
        rememberedUser={user}
        onLogin={() => handleLogin(false)}
        onSwitchAccount={() => handleLogin(true)}
        onOpenLocalMode={() => {
          setOfflineMode(true);
          setActiveTab(
            homePrefs.startPage === 'library' ? 'home' : homePrefs.startPage
          );
        }}
      />
    );
  }

  const isEditingBlockedByFilter = trackFilter.trim().length > 0;
  const exploreTargetPlaylist = playlists.find(
    (p) => p.id === exploreTargetPlaylistId
  );

  return (
    <div
      className={`min-h-screen text-[#F4F4F6] flex relative ${
        mobilePrefs.batterySaver || gamingModeOpen ? 'sonata-battery-saver' : ''
      }`}
    >
      {/* Custom Background Wallpaper Layer (per-user) */}
      {extendedAppearance.backgroundImageDataUrl && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        >
          <img
            src={extendedAppearance.backgroundImageDataUrl}
            alt=""
            className="h-full w-full object-cover scale-105"
            style={{
              filter: `blur(${extendedAppearance.bgBlurPx}px)`,
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundColor:
                extendedAppearance.bgMode === 'light'
                  ? `rgba(244, 241, 235, ${extendedAppearance.bgDimPct / 100})`
                  : `rgba(9, 9, 14, ${extendedAppearance.bgDimPct / 100})`,
            }}
          />
        </div>
      )}
      {/* Optional Subtle Animated Cosmic Aurora & Starfield Background */}
      <AnimatedAmbientBg
        active={
          extendedAppearance.animatedBg &&
          !extendedAppearance.reducedMotion &&
          !mobilePrefs.batterySaver &&
          !gamingModeOpen
        }
        isLoreMode={effectiveBgMode === 'lore_engine'}
        isLightMode={effectiveBgMode === 'light'}
      />
      {/* Ambient Cosmic Aura Layer */}
      <div
        aria-hidden="true"
        className="sonata-ambient-aura fixed inset-0 z-0 pointer-events-none"
      />
      <OfflineIndicator />
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (280px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 lg:z-20 h-[100dvh] w-[280px] shrink-0 bg-[#101014] border-r border-white/[0.07] flex flex-col transition-transform duration-200 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${currentTrack ? 'pb-2 lg:pb-[80px]' : ''}`}
      >
        <div className="px-4 py-3.5 flex items-center justify-between border-b border-white/[0.07]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setMobileSidebarOpen(false);
            }}
            title="Ir al Escritorio de Sonata"
            className="flex items-center gap-2.5 text-left hover:opacity-90 transition-opacity"
          >
            <span className="h-7 w-7 rounded-lg bg-[#FF3B4E]/15 border border-[#FF3B4E]/35 flex items-center justify-center shrink-0">
              <Disc3 className="h-4 w-4 text-[#FF3B4E]" />
            </span>
            <span className="text-lg font-bold tracking-tight text-white font-[var(--font-display)] whitespace-nowrap shrink-0">
              Sonata
            </span>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openSettings('appearance')}
              title="Ajustes de apariencia y widgets"
              aria-label="Abrir ajustes personales"
              className="p-1.5 rounded-lg text-[#9898A6] hover:bg-white/6 hover:text-white transition-colors"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Cerrar menú lateral"
              className="lg:hidden p-1.5 rounded-lg text-[#9898A6] hover:bg-white/6 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact Quick Mode Strip (replaces tall stacked cards to give playlists maximum room) */}
        <div className="px-3 pt-2.5 pb-2 border-b border-white/[0.06] space-y-2">
          <div
            className={`grid gap-1.5 ${
              token ? 'grid-cols-2' : 'grid-cols-3'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setMobileSidebarOpen(false);
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-medium transition-colors ${
                activeTab === 'home'
                  ? 'bg-white/[0.11] text-white'
                  : 'bg-white/[0.03] text-[#A2A2B0] hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <Home className="h-3.5 w-3.5 text-[#FF5263] shrink-0" />
              <span className="truncate">Inicio</span>
            </button>
            {token && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('explore');
                  setMobileSidebarOpen(false);
                }}
                className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-medium transition-colors ${
                  activeTab === 'explore'
                    ? 'bg-white/[0.11] text-white'
                    : 'bg-white/[0.03] text-[#A2A2B0] hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <Compass className="h-3.5 w-3.5 text-[#FF5263] shrink-0" />
                <span className="truncate">Explorar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('local');
                setMobileSidebarOpen(false);
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-medium transition-colors ${
                activeTab === 'local'
                  ? 'bg-white/[0.11] text-white'
                  : 'bg-white/[0.03] text-[#A2A2B0] hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5 text-[#FF5263] shrink-0" />
              <span className="truncate">Local</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('studio');
                setMobileSidebarOpen(false);
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-medium transition-colors ${
                activeTab === 'studio'
                  ? 'bg-white/[0.11] text-white'
                  : 'bg-white/[0.03] text-[#A2A2B0] hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 text-[#FF5263] shrink-0" />
              <span className="truncate">Estudio</span>
            </button>
          </div>

          {token ? (
            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_auto] gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPlaylistModalError(null);
                    setPlaylistModal({ open: true, mode: 'create' });
                    setMobileSidebarOpen(false);
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva playlist</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setImportError(null);
                    setImportModalOpen(true);
                    setMobileSidebarOpen(false);
                  }}
                  title="Abrir playlist por enlace o ID"
                  aria-label="Abrir playlist por enlace o ID"
                  className="px-2.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[#D4D4DC] hover:text-white transition-colors shrink-0"
                >
                  <Link2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#737380] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={playlistFilter}
                  onChange={(e) => setPlaylistFilter(e.target.value)}
                  placeholder="Filtrar playlists…"
                  className="w-full rounded-lg bg-[#09090B] border border-white/[0.08] pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-white/25"
                />
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleLogin(false)}
              disabled={isLoggingIn}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span>
                {isLoggingIn
                  ? 'Conectando…'
                  : sessionExpired
                  ? 'Reconectar Google'
                  : 'Conectar Google'}
              </span>
            </button>
          )}
        </div>

        {/* Dedicated Scrollable Playlist Selector */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-2.5 pb-6 space-y-1">
          {token && (
            <div className="px-1.5 pb-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSidebarListsOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#848491] hover:text-white truncate transition-colors"
                aria-expanded={sidebarListsOpen}
              >
                {sidebarListsOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  Tus listas ({allSidebarPlaylists.length})
                </span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {allSidebarPlaylists.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlaylistSelectorOpen(true);
                      setMobileSidebarOpen(false);
                    }}
                    title="Abrir selector amplio de playlists"
                    aria-label="Abrir selector amplio de playlists"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#B3B3BE] hover:text-white hover:bg-white/8 transition-colors"
                  >
                    <LayoutGrid className="h-3 w-3" />
                    <span>Ver todas</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    invalidatePlaylistCache();
                    loadLibrary(token, selectedPlaylistId || undefined);
                    if (selectedPlaylistId && selectedPlaylistId !== '__TEMP_MIX__') {
                      loadTracks(selectedPlaylistId, token, undefined, true);
                    }
                  }}
                  disabled={isLoadingPlaylists}
                  title="Actualizar listas"
                  aria-label="Actualizar listas"
                  className="p-1 rounded-md text-[#848491] hover:text-white hover:bg-white/6 transition-colors"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isLoadingPlaylists ? 'animate-spin' : ''
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {!sidebarListsOpen && token ? null : isLoadingPlaylists && allSidebarPlaylists.length === 0 ? (
            Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 px-2.5 py-2 rounded-xl animate-pulse"
              >
                <div className="h-10 w-10 rounded-lg bg-white/8 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-3/4 rounded bg-white/8" />
                  <div className="h-2.5 w-1/3 rounded bg-white/6" />
                </div>
              </div>
            ))
          ) : filteredPlaylists.length === 0 ? (
            <div className="px-2.5 py-6 text-center space-y-2">
              <p className="text-xs text-[#737380]">
                {allSidebarPlaylists.length === 0
                  ? 'No se encontraron playlists en este canal.'
                  : 'Ninguna lista coincide con el filtro.'}
              </p>
              {allSidebarPlaylists.length === 0 && (
                <button
                  type="button"
                  onClick={handleSwitchAccountOrChannel}
                  disabled={isLoggingIn}
                  className="text-xs font-medium text-[#FF5263] hover:underline"
                >
                  Cambiar cuenta o canal
                </button>
              )}
            </div>
          ) : (
            filteredPlaylists.map((pl) => {
              const active =
                activeTab === 'library' && selectedPlaylistId === pl.id;
              const isShufflingThis = shufflingPlaylistId === pl.id;

              return (
                <div
                  key={pl.id}
                  className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-xl transition-colors ${
                    active
                      ? 'bg-white/[0.09] text-white'
                      : 'text-[#B3B3BE] hover:bg-white/[0.045] hover:text-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('library');
                      setSelectedPlaylistId(pl.id);
                      setMobileSidebarOpen(false);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left py-0.5 pl-0.5"
                  >
                    <div className="relative h-9 w-9 rounded-lg overflow-hidden bg-[#181820] border border-white/[0.07] shrink-0 flex items-center justify-center">
                      {pl.isSystemLikes ? (
                        <div className="h-full w-full bg-gradient-to-br from-[#FF3B4E]/35 to-[#1A1A22] flex items-center justify-center">
                          <Heart className="h-4 w-4 text-[#FF5263] fill-[#FF5263]" />
                        </div>
                      ) : pl.isSystemMaster ? (
                        <div className="h-full w-full bg-gradient-to-br from-emerald-500/30 to-[#1A1A22] flex items-center justify-center">
                          <Layers className="h-4 w-4 text-emerald-400" />
                        </div>
                      ) : (
                        <img
                          src={pl.thumbnailUrl || EMPTY_PLAYLIST_COVER}
                          alt={pl.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium truncate">{pl.title}</p>
                      <p className="text-[11px] text-[#7E7E8B] tabular-nums truncate">
                        {pl.itemCount}{' '}
                        {pl.itemCount === 1 ? 'canción' : 'canciones'}
                        {pl.isTempMix
                          ? ' · Temporal'
                          : pl.isSystemMaster
                          ? ' · Local'
                          : pl.isExternal
                          ? ' · Enlace'
                          : ''}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShufflePlaylist(pl)}
                    disabled={isShufflingThis}
                    title={`Reproducir «${pl.title}» en aleatorio`}
                    aria-label={`Reproducir ${pl.title} en modo aleatorio`}
                    className={`p-1.5 rounded-lg shrink-0 transition-all ${
                      isShufflingThis
                        ? 'opacity-100 text-[#FF3B4E] bg-[#FF3B4E]/15'
                        : active
                        ? 'opacity-90 text-[#FF5263] hover:bg-[#FF3B4E]/15 hover:text-[#FF3B4E]'
                        : 'opacity-75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 text-[#8E8E9B] hover:bg-[#FF3B4E]/15 hover:text-[#FF5263]'
                    }`}
                  >
                    {isShufflingThis ? (
                      <Disc3 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Shuffle className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Compact Collapsible Account & App Footer (saves ~180px for playlist browsing) */}
        <div className="relative border-t border-white/[0.07] bg-[#0D0D11]">
          {sidebarAccountOpen && (
            <div className="p-3.5 border-b border-white/[0.07] space-y-2.5 bg-[#111117]">
              {token ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleSwitchAccountOrChannel}
                    disabled={isLoggingIn}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {isLoggingIn ? 'Cambiando…' : 'Cambiar canal'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] hover:bg-red-500/15 hover:border-red-500/35 text-[11px] font-medium text-[#D4D4DC] hover:text-red-200 transition-colors whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                    <span>Salir</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setOfflineMode(false)}
                  className="w-full px-3 py-1.5 rounded-lg border border-white/[0.08] hover:bg-white/6 text-[11px] font-medium text-[#B3B3BE] hover:text-white transition-colors"
                >
                  Volver a inicio de sesión
                </button>
              )}

              {isCreator && (
                <div className="rounded-xl border border-white/[0.08] bg-[#16161F] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-[#B3B3BE]">
                      Cuota API hoy (Creador)
                    </span>
                    <span
                      className={`font-[var(--font-mono)] tabular-nums font-semibold ${
                        quotaSnapshot.remainingPoints <= 1500
                          ? 'text-red-400'
                          : quotaSnapshot.remainingPoints <= 4000
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {quotaSnapshot.remainingPoints.toLocaleString('es-MX')} pts
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        quotaSnapshot.remainingPoints <= 1500
                          ? 'bg-red-500'
                          : quotaSnapshot.remainingPoints <= 4000
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            (quotaSnapshot.remainingPoints / quotaSnapshot.limit) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#7E7E8B] font-[var(--font-mono)] tabular-nums">
                    <span>
                      Usados: {quotaSnapshot.usedPoints.toLocaleString('es-MX')} /{' '}
                      {quotaSnapshot.limit.toLocaleString('es-MX')}
                    </span>
                    <span>
                      {quotaSnapshot.scope === 'shared'
                        ? `Global${
                            quotaSnapshot.activeUsersToday
                              ? ` (${quotaSnapshot.activeUsersToday})`
                              : ''
                          }`
                        : 'Local'}{' '}
                      · PT
                    </span>
                  </div>
                </div>
              )}

              <PWAInstallButton variant="sidebar" />

              <button
                type="button"
                onClick={() => openSettings('appearance')}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#D4D4DC] hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <Settings className="h-3.5 w-3.5 text-[#FF5263] shrink-0" />
                  <span className="truncate">Ajustes de estilo y widgets</span>
                </span>
              </button>

              <a
                href="https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh"
                target="_blank"
                rel="noopener noreferrer"
                title="Descargar uBlock Origin Lite en Chrome Web Store"
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] text-[#7E7E8B] hover:text-[#D4D4DC] hover:bg-white/[0.04] transition-colors whitespace-nowrap"
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">uBlock Origin Lite (Chrome)</span>
                </span>
                <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
              </a>
            </div>
          )}

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setSidebarAccountOpen((o) => !o)}
              className="flex-1 min-w-0 px-3.5 py-2.5 flex items-center justify-between gap-2.5 hover:bg-white/[0.04] transition-colors text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {token ? (
                  <img
                    src={
                      channel?.thumbnailUrl ||
                      user?.photoURL ||
                      EMPTY_PLAYLIST_COVER
                    }
                    alt={channel?.title || user?.displayName || 'Cuenta'}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-full object-cover bg-white/10 border border-white/10 shrink-0"
                  />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-white/8 border border-white/10 flex items-center justify-center shrink-0">
                    <HardDrive className="h-3.5 w-3.5 text-[#FF5263]" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">
                    {token
                      ? channel?.title || user?.displayName || 'Cuenta Google'
                      : 'Modo sin conexión'}
                  </p>
                  <p className="text-[11px] text-[#7E7E8B] truncate tabular-nums">
                    {isCreator
                      ? `${quotaSnapshot.remainingPoints.toLocaleString('es-MX')} pts API`
                      : token
                      ? channel?.customUrl || user?.email || 'Cuenta y opciones'
                      : 'App y opciones'}
                  </p>
                </div>
              </div>
              <ChevronUp
                className={`h-4 w-4 text-[#8E8E9B] shrink-0 transition-transform ${
                  sidebarAccountOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => openSettings('appearance')}
              title="Ajustes personales"
              aria-label="Ajustes personales"
              className="px-3 py-3 border-l border-white/[0.06] text-[#9898A6] hover:text-white hover:bg-white/[0.05] transition-colors shrink-0"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 min-w-0 flex flex-col relative z-10 ${
          currentTrack ? 'pb-[92px]' : 'pb-10'
        }`}
      >
        {/* Top Bar Contract: 3 zones */}
        <header className="sticky top-0 z-20 bg-[#09090B]/88 backdrop-blur-xl border-b border-white/[0.07] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Abrir listas"
              className="lg:hidden p-2 rounded-lg text-[#B3B3BE] hover:bg-white/6 hover:text-white shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm text-[#8E8E9B] truncate">
              <span>
                {activeTab === 'home'
                  ? 'Escritorio'
                  : activeTab === 'local'
                  ? 'Offline'
                  : activeTab === 'studio'
                  ? 'Estudio'
                  : activeTab === 'library'
                  ? 'Biblioteca'
                  : 'Explorar'}
              </span>
              {activeTab === 'library' && selectedPlaylist && (
                <>
                  <span className="mx-2" aria-hidden="true">
                    /
                  </span>
                  <span className="text-white font-medium">
                    {selectedPlaylist.title}
                  </span>
                </>
              )}
              {activeTab === 'local' && localFolderName && (
                <>
                  <span className="mx-2" aria-hidden="true">
                    /
                  </span>
                  <span className="text-white font-medium">
                    {localFolderName}
                  </span>
                </>
              )}
            </div>
          </div>

          <nav className="flex items-center gap-3.5 sm:gap-5 md:gap-6 text-sm font-medium shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'home'
                  ? 'text-white border-[#FF3B4E]'
                  : 'text-[#8E8E9B] border-transparent hover:text-white'
              }`}
            >
              Inicio
            </button>
            {(token || sessionExpired) && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('library')}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    activeTab === 'library'
                      ? 'text-white border-[#FF3B4E]'
                      : 'text-[#8E8E9B] border-transparent hover:text-white'
                  }`}
                >
                  Playlists
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('explore')}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    activeTab === 'explore'
                      ? 'text-white border-[#FF3B4E]'
                      : 'text-[#8E8E9B] border-transparent hover:text-white'
                  }`}
                >
                  Explorar
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('local')}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'local'
                  ? 'text-white border-[#FF3B4E]'
                  : 'text-[#8E8E9B] border-transparent hover:text-white'
              }`}
            >
              Local
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'studio'
                  ? 'text-white border-[#FF3B4E]'
                  : 'text-[#8E8E9B] border-transparent hover:text-white'
              }`}
            >
              Estudio
            </button>
          </nav>

          <div className="shrink-0 flex items-center gap-2">
            {mobilePrefs.showQuickModes && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setGamingModeOpen(true);
                  }}
                  title="Modo Videojuegos (bajo consumo y botones grandes)"
                  aria-label="Activar Modo Videojuegos"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Gamepad2 className="h-3.5 w-3.5 text-[#FF5263]" />
                  <span className="hidden 2xl:inline">Juegos</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setDriveModeOpen(true);
                  }}
                  title="Modo Auto / Escritorio (alto contraste y pantalla encendida)"
                  aria-label="Activar Modo Auto o Escritorio"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <CarFront className="h-3.5 w-3.5" />
                  <span className="hidden 2xl:inline">Auto</span>
                </button>
              </>
            )}
            {extendedAppearance.zenModeEnabled && (
              <button
                type="button"
                onClick={() => setZenOpen(true)}
                title="Modo Zen / Enfoque"
                aria-label="Activar Modo Zen"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Zen</span>
              </button>
            )}
            {userPrefs.pendingWidgets.includes('gemini_assistant') && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setAssistantDrawerOpen(true);
                }}
                title="Asistente Gemini (solo con internet)"
                aria-label="Abrir Asistente Gemini"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#FF5263]" />
                <span className="hidden xl:inline">Gemini</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openSettings('appearance')}
              title="Ajustes de estilo y widgets"
              aria-label="Abrir ajustes"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Ajustes</span>
            </button>

            <div className="hidden sm:block">
              {!token ? (
                <button
                  type="button"
                  onClick={() => handleLogin(false)}
                  disabled={isLoggingIn}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-white text-[#09090B] hover:bg-[#E4E4EA] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>
                    {isLoggingIn
                      ? 'Conectando…'
                      : sessionExpired
                      ? 'Reconectar Google'
                      : 'Conectar Google'}
                  </span>
                </button>
              ) : activeTab === 'library' &&
                selectedPlaylist &&
                isSelectedPlaylistEditable ? (
                <button
                  type="button"
                  onClick={() => setAddTracksOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-white text-[#09090B] hover:bg-[#E4E4EA] transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Añadir canciones</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPlaylistModalError(null);
                    setPlaylistModal({ open: true, mode: 'create' });
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-white text-[#09090B] hover:bg-[#E4E4EA] transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva playlist</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Resume Last Session Banner */}
        {pendingResumeSession && !currentTrack && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 rounded-2xl border border-white/10 bg-[#14141A] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-lg overflow-hidden bg-[#181820] shrink-0">
                <img
                  src={
                    pendingResumeSession.queue[pendingResumeSession.currentIndex]
                      ?.thumbnailUrl || EMPTY_PLAYLIST_COVER
                  }
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#FF8A96]">
                  Continuar donde te quedaste
                </p>
                <p className="text-xs font-medium text-white truncate">
                  {pendingResumeSession.queue[pendingResumeSession.currentIndex]
                    ?.title || 'Sesión anterior'}{' '}
                  <span className="text-[#8E8E9B] font-normal tabular-nums">
                    · {formatSeconds(pendingResumeSession.currentTime)} ·{' '}
                    {pendingResumeSession.queue.length} pistas
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDismissSavedSession}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#9898A6] hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={handleResumeSavedSession}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Reanudar</span>
              </button>
            </div>
          </div>
        )}

        {/* Toast feedback */}
        {toastMessage && (
          <div className="fixed top-20 right-6 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl bg-[#15151B]/95 backdrop-blur-md border-white/12 text-white flex items-center gap-2.5">
            {toastMessage.type === 'error' ? (
              <span className="text-red-400">{toastMessage.text}</span>
            ) : (
              <>
                <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{toastMessage.text}</span>
              </>
            )}
          </div>
        )}

        {/* Main View Content */}
        <main
          className={`flex-1 px-4 sm:px-8 py-8 max-w-6xl w-full mx-auto ${
            mobilePrefs.showBottomNav
              ? currentTrack
                ? 'pb-[148px] lg:pb-24'
                : 'pb-[84px] lg:pb-12'
              : currentTrack
                ? 'pb-24'
                : 'pb-10'
          }`}
        >
          {/* Non-disruptive Session Expired Banner (keeps music playing) */}
          {sessionExpired && !token && (
            <div className="mb-6 rounded-2xl bg-[#15151C] border border-white/12 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  El token temporal de sincronización expiró (~1 hora)
                </p>
                <p className="text-xs text-[#9898A6] leading-relaxed">
                  Tu música sigue sonando sin cortes. Pulsa reconectar si
                  necesitas cargar otra playlist, buscar canciones o guardar
                  cambios en YouTube.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleLogin(false)}
                disabled={isLoggingIn}
                className="px-4 py-2 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                {isLoggingIn ? 'Reconectando…' : 'Reconectar Google'}
              </button>
            </div>
          )}

          {/* Diagnostic / API Error Banner */}
          {libraryDiagnostic && (
            <div className="mb-6 rounded-2xl bg-red-500/10 border border-red-500/25 p-5 space-y-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <p className="text-sm font-semibold text-white">
                    Problema al cargar tus listas de YouTube
                  </p>
                  <p className="text-xs text-red-200 leading-relaxed">
                    {libraryDiagnostic.message}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pl-8">
                {libraryDiagnostic.needsReauth && (
                  <button
                    type="button"
                    onClick={handleSwitchAccountOrChannel}
                    disabled={isLoggingIn}
                    className="px-4 py-2 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {isLoggingIn
                      ? 'Conectando…'
                      : libraryDiagnostic.isNoChannel
                      ? 'Cambiar de canal o cuenta'
                      : 'Reconectar y conceder permiso'}
                  </button>
                )}
                {token && (
                  <button
                    type="button"
                    onClick={() => loadLibrary(token)}
                    className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Reintentar
                  </button>
                )}
              </div>
            </div>
          )}

          {userPrefs.widgetsEnabled &&
            (activeTab === 'library' || activeTab === 'local') && (
              <WidgetsWorkspace
                userId={user?.uid || null}
                widgetLayout={userPrefs.widgetLayout}
                activeWidgets={userPrefs.pendingWidgets}
                playlists={allSidebarPlaylists}
                localPlaylists={localPlaylists}
                localTracks={localTracks}
                recentHistory={recentHistory}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                activeTab={activeTab}
                sleepMode={sleepMode}
                sleepRemainingSec={sleepRemainingSec}
                onSleepTimerChange={(mode, sec) => {
                  setSleepMode(mode);
                  setSleepRemainingSec(sec);
                }}
                eqBands={eqBands}
                onEqBandsChange={setEqBands}
                karaokeMode={karaokeMode}
                onToggleKaraoke={() => setKaraokeMode((v) => !v)}
                onSelectPlaylist={(playlistId) => {
                  setActiveTab('library');
                  setSelectedPlaylistId(playlistId);
                }}
                onShufflePlaylist={handleShufflePlaylist}
                onPlayTrack={(track, qList) => {
                  let resolvedTrack = track;
                  if (track.source === 'local' && !track.localUrl) {
                    const match = localTracksRef.current.find(
                      (lt) => lt.id === track.id
                    );
                    if (!match) {
                      showToast(
                        'error',
                        'Esta pista local ya no está cargada en este navegador.'
                      );
                      return;
                    }
                    resolvedTrack = { ...track, localUrl: match.objectUrl };
                  }
                  const resolvedQueue = (qList || [resolvedTrack]).map((item) => {
                    if (item.source === 'local' && !item.localUrl) {
                      const m = localTracksRef.current.find(
                        (lt) => lt.id === item.id
                      );
                      return m ? { ...item, localUrl: m.objectUrl } : item;
                    }
                    return item;
                  });
                  playTrackFromList(resolvedTrack, resolvedQueue);
                }}
                onSaveVoiceNoteToLocal={async (
                  blob,
                  durationSec,
                  title,
                  openInStudio
                ) => {
                  const id = `voice_${Date.now()}_${Math.random()
                    .toString(36)
                    .slice(2, 7)}`;
                  const objectUrl = URL.createObjectURL(blob);
                  const ext = blob.type.includes('mp4')
                    ? 'm4a'
                    : blob.type.includes('ogg')
                    ? 'ogg'
                    : 'webm';
                  const newTrack: LocalTrack = {
                    id,
                    title,
                    artist: 'Nota de voz',
                    folderName: 'Notas de voz',
                    fileName: `${title.replace(/[^\w\s-]/g, '').trim() || 'nota'}.${ext}`,
                    fileSizeBytes: blob.size,
                    durationSeconds: durationSec,
                    durationFormatted: formatSeconds(durationSec),
                    objectUrl,
                    savedOffline: true,
                  };
                  setLocalTracks((prev) => [newTrack, ...prev]);
                  if (!localFolderName) {
                    setLocalFolderName('Notas de voz');
                  }
                  await saveSingleLocalTrackToDb(newTrack, blob);
                  showToast(
                    'info',
                    `Nota «${title}» guardada en Música local.`
                  );
                  if (openInStudio) {
                    setStudioInitialTrack(newTrack);
                    setActiveTab('studio');
                  }
                }}
                onPausePlayback={() => setIsPlaying(false)}
                onOpenLocalLibrary={() => setActiveTab('local')}
                onOpenStudio={() => setActiveTab('studio')}
                onOpenSettingsWidgets={() => openSettings('widgets')}
                onOpenSecretDisc={() => setSecretDiscOpen(true)}
                onExecuteAssistantAction={handleExecuteAssistantAction}
                onNotify={showToast}
              />
            )}

          {activeTab === 'home' ? (
            <DesktopHomeView
              userId={user?.uid || null}
              userName={
                channel?.title ||
                user?.displayName ||
                (token ? 'Creador Sonata' : 'Oyente')
              }
              isConnected={Boolean(token || sessionExpired)}
              playlists={allSidebarPlaylists}
              localPlaylists={localPlaylists}
              localTracks={localTracks}
              recentHistory={recentHistory}
              selectedPlaylist={selectedPlaylist}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              shufflingPlaylistId={shufflingPlaylistId}
              userPrefs={userPrefs}
              homePrefs={homePrefs}
              sleepMode={sleepMode}
              sleepRemainingSec={sleepRemainingSec}
              onSleepTimerChange={(mode, sec) => {
                setSleepMode(mode);
                setSleepRemainingSec(sec);
              }}
              eqBands={eqBands}
              onEqBandsChange={setEqBands}
              karaokeMode={karaokeMode}
              onToggleKaraoke={() => setKaraokeMode((v) => !v)}
              onTogglePlayPause={() => setIsPlaying((p) => !p)}
              onNextTrack={handleNextTrack}
              onPlayTrack={(track, qList) => {
                let resolvedTrack = track;
                if (track.source === 'local' && !track.localUrl) {
                  const match = localTracksRef.current.find(
                    (lt) => lt.id === track.id
                  );
                  if (!match) {
                    showToast(
                      'error',
                      'Esta pista local ya no está cargada en este navegador.'
                    );
                    return;
                  }
                  resolvedTrack = { ...track, localUrl: match.objectUrl };
                }
                const resolvedQueue = (qList || [resolvedTrack]).map((item) => {
                  if (item.source === 'local' && !item.localUrl) {
                    const m = localTracksRef.current.find(
                      (lt) => lt.id === item.id
                    );
                    return m ? { ...item, localUrl: m.objectUrl } : item;
                  }
                  return item;
                });
                playTrackFromList(resolvedTrack, resolvedQueue);
              }}
              onOpenLibrary={(playlistId) => {
                if (playlistId) {
                  setSelectedPlaylistId(playlistId);
                }
                setActiveTab('library');
              }}
              onShufflePlaylist={handleShufflePlaylist}
              onPlayLocalPlaylist={(lp, doShuffle) => {
                const matched = lp.trackIds
                  .map((tid) =>
                    localTracksRef.current.find((lt) => lt.id === tid)
                  )
                  .filter((lt): lt is LocalTrack => Boolean(lt));
                if (matched.length === 0) {
                  showToast(
                    'error',
                    'No se encontraron pistas locales cargadas para esta lista.'
                  );
                  return;
                }
                const playable: PlayableTrack[] = matched.map((lt) => ({
                  id: lt.id,
                  videoId: lt.id,
                  title: lt.title,
                  artist: lt.artist,
                  thumbnailUrl: '',
                  durationSeconds: lt.durationSeconds,
                  durationFormatted: lt.durationFormatted,
                  source: 'local',
                  localUrl: lt.objectUrl,
                }));
                const ordered = doShuffle
                  ? [...playable].sort(() => Math.random() - 0.5)
                  : playable;
                if (doShuffle) setShufflePlay(true);
                playTrackFromList(ordered[0], ordered);
              }}
              onShuffleAllLocal={() => {
                const tracks = localTracksRef.current;
                if (tracks.length === 0) return;
                const playable: PlayableTrack[] = tracks.map((lt) => ({
                  id: lt.id,
                  videoId: lt.id,
                  title: lt.title,
                  artist: lt.artist,
                  thumbnailUrl: '',
                  durationSeconds: lt.durationSeconds,
                  durationFormatted: lt.durationFormatted,
                  source: 'local',
                  localUrl: lt.objectUrl,
                }));
                const rand =
                  playable[Math.floor(Math.random() * playable.length)];
                setShufflePlay(true);
                playTrackFromList(rand, playable);
              }}
              onOpenExplore={() => setActiveTab('explore')}
              onOpenLocalLibrary={() => setActiveTab('local')}
              onOpenStudio={() => setActiveTab('studio')}
              onOpenCreatePlaylist={() => {
                setPlaylistModalError(null);
                setPlaylistModal({ open: true, mode: 'create' });
              }}
              onOpenAllPlaylistsModal={() => setPlaylistSelectorOpen(true)}
              onOpenSettings={(tab = 'appearance') => openSettings(tab)}
              onOpenSecretDisc={() => setSecretDiscOpen(true)}
              onSaveVoiceNoteToLocal={async (
                blob,
                durationSec,
                title,
                openInStudio
              ) => {
                const id = `voice_${Date.now()}_${Math.random()
                  .toString(36)
                  .slice(2, 7)}`;
                const objectUrl = URL.createObjectURL(blob);
                const ext = blob.type.includes('mp4')
                  ? 'm4a'
                  : blob.type.includes('ogg')
                  ? 'ogg'
                  : 'webm';
                const newTrack: LocalTrack = {
                  id,
                  title,
                  artist: 'Nota de voz',
                  folderName: 'Notas de voz',
                  fileName: `${title.replace(/[^\w\s-]/g, '').trim() || 'nota'}.${ext}`,
                  fileSizeBytes: blob.size,
                  durationSeconds: durationSec,
                  durationFormatted: formatSeconds(durationSec),
                  objectUrl,
                  savedOffline: true,
                };
                setLocalTracks((prev) => [newTrack, ...prev]);
                if (!localFolderName) {
                  setLocalFolderName('Notas de voz');
                }
                await saveSingleLocalTrackToDb(newTrack, blob);
                showToast(
                  'info',
                  `Nota «${title}» guardada en Música local.`
                );
                if (openInStudio) {
                  setStudioInitialTrack(newTrack);
                  setActiveTab('studio');
                }
              }}
              onPausePlayback={() => setIsPlaying(false)}
              activeTab={activeTab}
              onExecuteAssistantAction={handleExecuteAssistantAction}
              onNotify={showToast}
            />
          ) : activeTab === 'studio' ? (
            <StudioView
              localTracks={localTracks}
              loadedPlaylistTracks={draftTracks
                .filter((t) => !t.isUnavailable && t.videoId)
                .map((t) => ({ id: t.videoId, title: t.title, artist: t.artist }))}
              initialTrack={studioInitialTrack}
              onConsumeInitialTrack={() => setStudioInitialTrack(null)}
              onPauseMainPlayer={() => setIsPlaying(false)}
              onNotify={showToast}
              onAddToLocalLibrary={(newTrack, playImmediately) => {
                const trackWithOfflineFlag: LocalTrack = {
                  ...newTrack,
                  savedOffline: true,
                };
                const updated = [trackWithOfflineFlag, ...localTracksRef.current];
                setLocalTracks(updated);
                if (!localFolderName) {
                  setLocalFolderName('Estudio Sonata');
                }
                fetch(newTrack.objectUrl)
                  .then((r) => r.blob())
                  .then((blob) =>
                    saveSingleLocalTrackToDb(trackWithOfflineFlag, blob)
                  )
                  .catch(() => {});

                if (playImmediately) {
                  const toPlayable = (t: LocalTrack): PlayableTrack => ({
                    id: t.id,
                    videoId: t.id,
                    title: t.title,
                    artist: t.artist,
                    thumbnailUrl: '',
                    durationSeconds: t.durationSeconds,
                    durationFormatted: t.durationFormatted,
                    source: 'local',
                    localUrl: t.objectUrl,
                  });
                  const queueList = updated.map(toPlayable);
                  playTrackFromList(queueList[0], queueList);
                }
              }}
            />
          ) : activeTab === 'local' ? (
            <LocalLibraryView
              tracks={localTracks}
              rootFolderName={localFolderName}
              localPlaylists={localPlaylists}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              onTracksLoaded={(tracks, folder, fileBlobs) => {
                const marked: LocalTrack[] = tracks.map((t) => ({
                  ...t,
                  savedOffline: true,
                }));
                setLocalTracks((prev) => {
                  const markedIds = new Set(marked.map((m) => m.id));
                  return [...marked, ...prev.filter((p) => !markedIds.has(p.id))];
                });
                setLocalFolderName(folder);
                const entries = marked
                  .map((t) => {
                    const blob = fileBlobs.get(t.id);
                    return blob ? { track: t, blob } : null;
                  })
                  .filter(
                    (e): e is { track: LocalTrack; blob: Blob } => e !== null
                  );
                saveLocalTracksToDb(entries, false).catch(() => {});
                showToast(
                  'info',
                  `${tracks.length} canciones guardadas offline desde «${folder}».`
                );
              }}
              onUpdateTrackMeta={(trackId, patch) => {
                setLocalTracks((prev) =>
                  prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t))
                );
              }}
              onDeleteTrack={(trackId) => {
                setLocalTracks((prev) => prev.filter((t) => t.id !== trackId));
                deleteLocalTrackFromDb(trackId).catch(() => {});
              }}
              onPlayTrack={(track, q) => playTrackFromList(track, q)}
              onAddToQueue={handleAddToQueue}
              onSaveLocalPlaylist={async (pl) => {
                await saveLocalPlaylistToDb(pl);
                setLocalPlaylists((prev) => {
                  const exists = prev.some((p) => p.id === pl.id);
                  return exists
                    ? prev.map((p) => (p.id === pl.id ? pl : p))
                    : [pl, ...prev];
                });
              }}
              onDeleteLocalPlaylist={async (plId) => {
                await deleteLocalPlaylistFromDb(plId);
                setLocalPlaylists((prev) => prev.filter((p) => p.id !== plId));
              }}
              onClearLibrary={() => {
                revokeLocalTracks(localTracksRef.current);
                setLocalTracks([]);
                setLocalFolderName('');
                clearSavedLocalTracksInDb().catch(() => {});
              }}
              onOpenStudio={() => setActiveTab('studio')}
              onEditInStudio={(track) => {
                setStudioInitialTrack(track);
                setActiveTab('studio');
              }}
              onNotify={showToast}
            />
          ) : activeTab === 'explore' ? (
            <div className="space-y-8">
              {/* Search & Discovery Header */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-6 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
                      Explorar y descubrir música
                    </h1>
                    <p className="text-sm text-[#9898A6] max-w-2xl">
                      Busca cualquier canción o artista en YouTube Music, o
                      escucha las recomendaciones que rotan automáticamente cada
                      vez que entras o cambias de página.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateTempMix}
                    disabled={isGeneratingTempMix || !token}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-center disabled:opacity-50"
                  >
                    {isGeneratingTempMix ? (
                      <Disc3 className="h-4 w-4 animate-spin text-[#FF3B4E]" />
                    ) : (
                      <Shuffle className="h-4 w-4 text-[#FF3B4E]" />
                    )}
                    <span>
                      {isGeneratingTempMix
                        ? 'Generando mix…'
                        : 'Generar mix temporal'}
                    </span>
                  </button>
                </div>

                <form
                  onSubmit={handleExploreSearch}
                  className="space-y-3"
                >
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="h-4 w-4 text-[#737380] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={exploreQuery}
                        onChange={(e) => {
                          const v = e.target.value;
                          setExploreQuery(v);
                          if (!v.trim() && hasExplored) {
                            setHasExplored(false);
                            setExploreResults([]);
                          }
                        }}
                        placeholder="Buscar canción, artista, sesión o álbum…"
                        className="w-full rounded-xl bg-[#09090B] border border-white/10 pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E]"
                      />
                      {exploreQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setExploreQuery('');
                            setHasExplored(false);
                            setExploreResults([]);
                          }}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#737380] hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {playlists.length > 0 && (
                      <select
                        value={exploreTargetPlaylistId}
                        onChange={(e) =>
                          setExploreTargetPlaylistId(e.target.value)
                        }
                        aria-label="Playlist de destino"
                        className="rounded-xl bg-[#09090B] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3B4E] sm:max-w-[230px]"
                      >
                        {playlists.map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            Añadir a: {pl.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="submit"
                      disabled={isExploring || !exploreQuery.trim()}
                      className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {isExploring ? 'Buscando…' : 'Buscar música'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#09090B] border border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => setExploreMusicOnly(true)}
                        className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          exploreMusicOnly
                            ? 'bg-white/12 text-white'
                            : 'text-[#8E8E9B] hover:text-white'
                        }`}
                      >
                        Solo música
                      </button>
                      <button
                        type="button"
                        onClick={() => setExploreMusicOnly(false)}
                        className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          !exploreMusicOnly
                            ? 'bg-white/12 text-white'
                            : 'text-[#8E8E9B] hover:text-white'
                        }`}
                      >
                        Todo YouTube
                      </button>
                    </div>

                    {hasExplored && (
                      <button
                        type="button"
                        onClick={() => {
                          setHasExplored(false);
                          setExploreQuery('');
                          setExploreResults([]);
                        }}
                        className="text-xs font-medium text-[#FF5263] hover:text-white transition-colors whitespace-nowrap"
                      >
                        Volver a recomendados rotativos
                      </button>
                    )}
                  </div>
                </form>
              </section>

              {/* Search Results View OR Rotating Recommendations View */}
              {hasExplored ? (
                isExploring ? (
                  <div className="space-y-2">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-4 p-3 rounded-xl bg-[#111115] animate-pulse"
                      >
                        <div className="h-12 w-12 rounded-lg bg-white/8" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3.5 w-1/2 rounded bg-white/8" />
                          <div className="h-3 w-1/4 rounded bg-white/6" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : exploreResults.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-12 text-center space-y-3">
                    <Music className="h-8 w-8 text-[#737380] mx-auto" />
                    <p className="text-base font-medium text-white">
                      Sin resultados para «{exploreQuery}»
                    </p>
                    <p className="text-xs text-[#8E8E9B] max-w-md mx-auto">
                      Intenta con otro artista, título o cambia el filtro a «Todo
                      YouTube».
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-sm text-[#9898A6]">
                        Resultados para{' '}
                        <span className="text-white font-medium">
                          «{exploreQuery}»
                        </span>
                        <span className="mx-2" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums">
                          {exploreResults.length} canciones
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const list = exploreResults.map((r) => ({
                              ...r,
                              id: r.videoId,
                            }));
                            playTrackFromList(list[0], list);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Reproducir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const list = exploreResults.map((r) => ({
                              ...r,
                              id: r.videoId,
                            }));
                            setShufflePlay(true);
                            playTrackFromList(
                              list[Math.floor(Math.random() * list.length)],
                              list
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <Shuffle className="h-3.5 w-3.5 text-[#FF5263]" />
                          <span>Aleatorio</span>
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-white/[0.05] border border-white/[0.08] rounded-2xl bg-[#111115] overflow-hidden">
                      {exploreResults.map((item) => {
                        const isCurrent = currentTrack?.videoId === item.videoId;
                        return (
                          <div
                            key={item.videoId}
                            className={`flex items-center justify-between gap-4 px-4 py-3 transition-colors ${
                              isCurrent
                                ? 'bg-[#FF3B4E]/[0.07]'
                                : 'hover:bg-white/[0.04]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                playTrackFromList(
                                  { ...item, id: item.videoId },
                                  exploreResults.map((r) => ({
                                    ...r,
                                    id: r.videoId,
                                  }))
                                )
                              }
                              className="flex items-center gap-3.5 min-w-0 flex-1 text-left group"
                            >
                              <div className="relative h-12 w-12 rounded-lg overflow-hidden bg-[#181820] border border-white/[0.07] shrink-0">
                                <img
                                  src={
                                    item.thumbnailUrl || EMPTY_PLAYLIST_COVER
                                  }
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                                <div
                                  className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
                                    isCurrent
                                      ? 'opacity-100'
                                      : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  {isCurrent && isPlaying ? (
                                    <Pause className="h-4 w-4 text-white fill-white" />
                                  ) : (
                                    <Play className="h-4 w-4 text-white fill-white ml-0.5" />
                                  )}
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-sm font-medium truncate ${
                                    isCurrent ? 'text-[#FF5263]' : 'text-white'
                                  }`}
                                >
                                  {item.title}
                                </p>
                                <p className="text-xs text-[#8E8E9B] truncate">
                                  {item.artist}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                              <span className="text-xs font-[var(--font-mono)] text-[#8E8E9B] tabular-nums hidden sm:inline">
                                {item.durationFormatted}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAddToQueue({
                                    ...item,
                                    id: item.videoId,
                                  })
                                }
                                title="Añadir a la cola"
                                aria-label={`Añadir ${item.title} a la cola`}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-[#9898A6] hover:text-white transition-colors shrink-0"
                              >
                                <ListPlus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={playlists.length === 0}
                                onClick={() => setPendingExploreAdd(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-[#FF3B4E] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Añadir</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : (
                /* Rotating Recommendations Section */
                <section className="space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold text-white tracking-tight">
                        Recomendados que rotan para ti
                      </h2>
                      <p className="text-xs text-[#8E8E9B]">
                        {recContextLabel
                          ? `${recContextLabel} · Cambia automáticamente en cada visita o al rotar`
                          : 'Selección rotativa en tiempo real desde YouTube Music'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={
                          recommendations.length === 0 ||
                          isLoadingRecommendations
                        }
                        onClick={() => {
                          const list = recommendations.map((r) => ({
                            ...r,
                            id: r.videoId,
                          }));
                          playTrackFromList(list[0], list);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Reproducir</span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          recommendations.length === 0 ||
                          isLoadingRecommendations
                        }
                        onClick={() => {
                          const list = recommendations.map((r) => ({
                            ...r,
                            id: r.videoId,
                          }));
                          setShufflePlay(true);
                          playTrackFromList(
                            list[Math.floor(Math.random() * list.length)],
                            list
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                      >
                        <Shuffle className="h-3.5 w-3.5 text-[#FF5263]" />
                        <span>Aleatorio</span>
                      </button>

                      <button
                        type="button"
                        disabled={isLoadingRecommendations}
                        onClick={() =>
                          loadRotatedRecommendations(recCategory, true, true)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/10 bg-[#111115] hover:bg-white/8 text-xs font-medium text-[#E4E4EC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            isLoadingRecommendations ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Rotar música nueva</span>
                      </button>
                    </div>
                  </div>

                  {/* Category / Mood Switcher */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'global', label: 'Rotación global' },
                        { id: 'latam', label: 'Latino & Urbano' },
                        { id: 'rock_indie', label: 'Rock & Indie' },
                        { id: 'chill_lofi', label: 'Chill & Electrónica' },
                        { id: 'afines', label: 'Según tu biblioteca' },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setRecCategory(cat.id);
                          loadRotatedRecommendations(cat.id, true, false);
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                          recCategory === cat.id
                            ? 'bg-white/12 border-white/25 text-white'
                            : 'bg-[#111115] border-white/[0.08] text-[#9898A6] hover:text-white hover:border-white/20'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {recError ? (
                    <div className="rounded-2xl bg-red-500/10 border border-red-500/25 p-5 flex items-center justify-between gap-4">
                      <p className="text-sm text-red-200">{recError}</p>
                      <button
                        type="button"
                        onClick={() =>
                          loadRotatedRecommendations(recCategory, false, true)
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-medium text-white whitespace-nowrap shrink-0"
                      >
                        Reintentar
                      </button>
                    </div>
                  ) : isLoadingRecommendations ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {Array.from({ length: 8 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-white/[0.07] bg-[#111115] p-3 space-y-3 animate-pulse"
                        >
                          <div className="aspect-video w-full rounded-xl bg-white/8" />
                          <div className="space-y-1.5">
                            <div className="h-3.5 w-4/5 rounded bg-white/8" />
                            <div className="h-3 w-1/2 rounded bg-white/6" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : recommendations.length === 0 ? (
                    <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-12 text-center space-y-3">
                      <Music className="h-8 w-8 text-[#737380] mx-auto" />
                      <p className="text-base font-medium text-white">
                        No pudimos cargar recomendaciones ahora
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          loadRotatedRecommendations('global', true, true)
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Rotar de nuevo</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {recommendations.map((item) => {
                        const isCurrent = currentTrack?.videoId === item.videoId;
                        const queueList = recommendations.map((r) => ({
                          ...r,
                          id: r.videoId,
                        }));

                        return (
                          <div
                            key={item.videoId}
                            className={`group rounded-2xl border p-3 flex flex-col gap-3 transition-colors ${
                              isCurrent
                                ? 'bg-[#FF3B4E]/[0.08] border-[#FF3B4E]/45'
                                : 'bg-[#111115] border-white/[0.08] hover:border-white/20 hover:bg-[#15151B]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                playTrackFromList(
                                  { ...item, id: item.videoId },
                                  queueList
                                )
                              }
                              className="text-left space-y-2.5 flex-1"
                            >
                              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#181820]">
                                <img
                                  src={
                                    item.thumbnailUrl || EMPTY_PLAYLIST_COVER
                                  }
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                                <div
                                  className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                                    isCurrent
                                      ? 'opacity-100'
                                      : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  <div className="h-10 w-10 rounded-full bg-[#FF3B4E] text-white flex items-center justify-center shadow-lg">
                                    {isCurrent && isPlaying ? (
                                      <Pause className="h-4 w-4 fill-current" />
                                    ) : (
                                      <Play className="h-4 w-4 fill-current ml-0.5" />
                                    )}
                                  </div>
                                </div>
                                {item.durationFormatted !== '--:--' && (
                                  <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-[var(--font-mono)] text-white tabular-nums">
                                    {item.durationFormatted}
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0 space-y-0.5">
                                <p
                                  className={`text-sm font-semibold line-clamp-1 ${
                                    isCurrent ? 'text-[#FF5263]' : 'text-white'
                                  }`}
                                  title={item.title}
                                >
                                  {item.title}
                                </p>
                                <p
                                  className="text-xs text-[#8E8E9B] truncate"
                                  title={item.artist}
                                >
                                  {item.artist}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                              {isCurrent && isPlaying ? (
                                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#FF5263]">
                                  <div className="flex items-end gap-0.5 h-3">
                                    <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-1" />
                                    <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-2" />
                                    <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-3" />
                                  </div>
                                  <span>Sonando</span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#737380] font-[var(--font-mono)] tabular-nums">
                                  {item.durationFormatted}
                                </span>
                              )}

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddToQueue({
                                      ...item,
                                      id: item.videoId,
                                    })
                                  }
                                  title="Añadir a la cola"
                                  aria-label={`Añadir ${item.title} a la cola`}
                                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-[#9898A6] hover:text-white transition-colors shrink-0"
                                >
                                  <ListPlus className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={playlists.length === 0}
                                  onClick={() => setPendingExploreAdd(item)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-[#FF3B4E] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Añadir</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          ) : !selectedPlaylist ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-10 sm:p-12 text-center space-y-5 mt-2">
              <div className="h-14 w-14 rounded-2xl bg-[#181820] border border-white/8 flex items-center justify-center mx-auto text-[#9898A6]">
                <ListMusic className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-white">
                  {isLoadingPlaylists
                    ? 'Buscando tus listas en YouTube…'
                    : 'No aparecieron playlists propias en este canal'}
                </h2>
                <p className="text-sm text-[#8E8E9B] max-w-lg mx-auto leading-relaxed">
                  {isLoadingPlaylists
                    ? 'Estamos consultando tu biblioteca de YouTube y YouTube Music.'
                    : 'Si tus listas están en otro canal de YouTube (Cuenta de Marca), cambia de canal al iniciar sesión. También puedes abrir cualquier playlist con su enlace o crear una nueva.'}
                </p>
              </div>
              {!isLoadingPlaylists && (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleSwitchAccountOrChannel}
                    disabled={isLoggingIn}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors whitespace-nowrap"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>Cambiar canal o cuenta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImportError(null);
                      setImportModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors whitespace-nowrap"
                  >
                    <Link2 className="h-4 w-4" />
                    <span>Abrir por enlace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaylistModalError(null);
                      setPlaylistModal({ open: true, mode: 'create' });
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-sm font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Crear nueva playlist</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Atmospheric Playlist Hero Header */}
              <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111115] p-6 sm:p-8">
                {!selectedPlaylist.isSystemLikes && !selectedPlaylist.isSystemMaster && (
                  <img
                    src={
                      selectedPlaylist.thumbnailUrl ||
                      draftTracks[0]?.thumbnailUrl ||
                      EMPTY_PLAYLIST_COVER
                    }
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none select-none absolute inset-0 h-full w-full object-cover opacity-20 blur-3xl scale-110"
                  />
                )}
                {selectedPlaylist.isSystemLikes && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#FF3B4E]/15 via-transparent to-transparent"
                  />
                )}
                {selectedPlaylist.isSystemMaster && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-500/15 via-transparent to-transparent"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111115] via-[#111115]/75 to-[#111115]/50"
                />

                <div className="relative flex flex-col md:flex-row items-start md:items-end gap-6">
                  {selectedPlaylist.isSystemLikes ? (
                    <div className="h-36 w-36 sm:h-44 sm:w-44 rounded-xl bg-gradient-to-br from-[#FF3B4E]/35 via-[#1C1C24] to-[#111115] border border-white/12 shrink-0 shadow-2xl flex items-center justify-center">
                      <Heart className="h-14 w-14 text-[#FF5263] fill-[#FF5263]" />
                    </div>
                  ) : selectedPlaylist.isSystemMaster ? (
                    <div className="h-36 w-36 sm:h-44 sm:w-44 rounded-xl bg-gradient-to-br from-emerald-500/30 via-[#1C1C24] to-[#111115] border border-emerald-400/20 shrink-0 shadow-2xl flex items-center justify-center">
                      <Layers className="h-14 w-14 text-emerald-400" />
                    </div>
                  ) : (
                    <img
                      src={
                        selectedPlaylist.thumbnailUrl ||
                        draftTracks[0]?.thumbnailUrl ||
                        EMPTY_PLAYLIST_COVER
                      }
                      alt={selectedPlaylist.title}
                      referrerPolicy="no-referrer"
                      className="h-36 w-36 sm:h-44 sm:w-44 rounded-xl object-cover bg-[#16161C] border border-white/12 shrink-0 shadow-2xl"
                    />
                  )}

                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A2A2B0]">
                      <span>
                        {selectedPlaylist.isTempMix
                          ? 'Playlist temporal · Se borra al cambiar de playlist si no la guardas'
                          : selectedPlaylist.isSystemMaster
                          ? 'Lista local permanente · 0 cuota hasta reconectar'
                          : selectedPlaylist.isSystemLikes
                          ? 'Lista automática'
                          : selectedPlaylist.isExternal
                          ? `Importada · ${selectedPlaylist.channelTitle}`
                          : PRIVACY_LABELS[selectedPlaylist.privacyStatus] ||
                            'Privada'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {draftTracks.length}{' '}
                        {draftTracks.length === 1 ? 'canción' : 'canciones'}
                      </span>
                      {totalPlaylistSeconds > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatTotalDuration(totalPlaylistSeconds)}
                          </span>
                        </>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                      {selectedPlaylist.title}
                    </h1>

                    {selectedPlaylist.description && (
                      <p className="text-sm text-[#A2A2B0] max-w-2xl line-clamp-2">
                        {selectedPlaylist.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handlePlayPlaylist}
                        disabled={draftTracks.length === 0}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-sm font-semibold text-white transition-colors shadow-[0_4px_20px_rgba(255,59,78,0.25)] whitespace-nowrap shrink-0 disabled:opacity-45"
                      >
                        {currentTrack &&
                        isPlaying &&
                        draftTracks.some((t) => t.id === currentTrack.id) ? (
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
                        onClick={() => handleShufflePlaylist(selectedPlaylist)}
                        disabled={
                          draftTracks.length === 0 ||
                          shufflingPlaylistId === selectedPlaylist.id
                        }
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/10 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                      >
                        <Shuffle className="h-4 w-4 text-[#FF5263]" />
                        <span>Aleatorio</span>
                      </button>

                      {allSidebarPlaylists.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setPlaylistSelectorOpen(true)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/10 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <LayoutGrid className="h-4 w-4 text-[#B3B3BE]" />
                          <span className="tabular-nums">
                            Cambiar lista ({allSidebarPlaylists.length})
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          setPlaylistQrTarget({
                            id: selectedPlaylist.id,
                            title: selectedPlaylist.title,
                            itemCount: selectedPlaylist.itemCount,
                          });
                        }}
                        title="Generar código QR o enlace NFC para abrir esta lista al instante"
                        className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/10 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        <QrCode className="h-4 w-4 text-[#5CD8EE]" />
                        <span className="hidden sm:inline">QR / NFC</span>
                      </button>

                      {extendedAppearance.perPlaylistTheme && (
                        <select
                          aria-label="Tema visual de esta playlist"
                          title="Tema visual solo para esta playlist"
                          value={playlistThemeMap[selectedPlaylist.id] || ''}
                          onChange={(e) => {
                            const val = e.target.value as ExtendedBgMode | '';
                            setPlaylistThemeMap((prev) => {
                              const next = { ...prev };
                              if (!val) {
                                delete next[selectedPlaylist.id];
                              } else {
                                next[selectedPlaylist.id] = val;
                              }
                              savePlaylistThemeMap(user?.uid || null, next);
                              return next;
                            });
                          }}
                          className="rounded-xl bg-white/[0.08] border border-white/12 px-3 py-2.5 text-xs font-medium text-white focus:outline-none focus:border-[#FF3B4E]"
                        >
                          <option value="" className="bg-[#101014] text-white">
                            Tema general
                          </option>
                          <option
                            value="lore_engine"
                            className="bg-[#101014] text-white"
                          >
                            Lore Engine
                          </option>
                          <option value="oled" className="bg-[#101014] text-white">
                            Negro OLED
                          </option>
                          <option value="light" className="bg-[#101014] text-white">
                            Papel claro
                          </option>
                          <option value="preset" className="bg-[#101014] text-white">
                            Preset base
                          </option>
                        </select>
                      )}

                      {isSelectedPlaylistEditable ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setAddTracksOpen(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/14 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
                          >
                            <Plus className="h-4 w-4" />
                            <span>Añadir canciones</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setPlaylistModalError(null);
                              setPlaylistModal({ open: true, mode: 'edit' });
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/10 bg-black/25 hover:bg-white/8 text-sm font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmDeletePlaylistOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/10 bg-black/25 hover:border-red-500/40 hover:bg-red-500/10 text-sm font-medium text-[#9898A6] hover:text-red-300 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </>
                      ) : selectedPlaylist.isSystemMaster ? (
                        <button
                          type="button"
                          onClick={() => setMasterModalOpen(true)}
                          disabled={isUpdatingMaster}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                        >
                          <RefreshCw
                            className={`h-4 w-4 text-emerald-300 ${
                              isUpdatingMaster ? 'animate-spin' : ''
                            }`}
                          />
                          <span>
                            {draftTracks.length > 0
                              ? 'Reconectar / Actualizar'
                              : 'Escanear playlists'}
                          </span>
                        </button>
                      ) : selectedPlaylist.isTempMix ? (
                        <button
                          type="button"
                          disabled={draftTracks.length === 0}
                          onClick={() => setConfirmCloneOpen(true)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                        >
                          <Save className="h-4 w-4" />
                          <span>Guardar como playlist</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={draftTracks.length === 0}
                          onClick={() => setConfirmCloneOpen(true)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                        >
                          <Copy className="h-4 w-4" />
                          <span>Guardar copia editable para ordenar</span>
                        </button>
                      )}

                      {!selectedPlaylist.isTempMix && !selectedPlaylist.isSystemMaster && (
                        <a
                          href={
                            selectedPlaylist.isSystemLikes
                              ? 'https://music.youtube.com/playlist?list=LM'
                              : `https://music.youtube.com/playlist?list=${encodeURIComponent(
                                  selectedPlaylist.id
                                )}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/10 bg-black/25 hover:bg-white/8 text-sm font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Abrir en YouTube Music</span>
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={draftTracks.length === 0}
                        onClick={() => setExportModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/10 bg-black/25 hover:bg-white/8 text-sm font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Exportar respaldo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Ordering & Filter Toolbar */}
              <section className="space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="relative w-full lg:w-72">
                    <Search className="h-3.5 w-3.5 text-[#737380] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={trackFilter}
                      onChange={(e) => setTrackFilter(e.target.value)}
                      placeholder="Buscar canción o artista…"
                      className="w-full rounded-xl bg-[#111115] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-white/25"
                    />
                  </div>

                  {selectedPlaylist.isSystemLikes && (
                    <div
                      className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#111115] border border-white/[0.08] shrink-0"
                      role="group"
                      aria-label="Filtro de Tus Me Gusta"
                    >
                      {(
                        [
                          { id: 'music', label: 'Solo canciones', title: 'Estricto: categoría Música, canales - Topic y temas musicales sin categorías ajenas.' },
                          { id: 'flexible', label: 'Flexible', title: 'Incluye también OSTs, covers, remixes, lyrics y temas musicales en Entretenimiento, Cine o Gaming.' },
                          { id: 'all', label: 'Todos los Me Gusta', title: 'Muestra todos los videos con Me Gusta sin filtrar.' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isLoadingTracks}
                          title={opt.title}
                          onClick={() => {
                            if (likedFilterMode !== opt.id) {
                              setLikedFilterMode(opt.id);
                              loadTracks('__LIKED__', token || undefined, opt.id);
                            }
                          }}
                          className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            likedFilterMode === opt.id
                              ? 'bg-white/12 text-white'
                              : 'text-[#8E8E9B] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {!isSelectedPlaylistEditable && draftTracks.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[#848491] mr-1 flex items-center gap-1.5">
                        <ArrowUpDown className="h-3.5 w-3.5" />
                        <span>Orden de vista:</span>
                      </span>
                      {(
                        [
                          { id: 'original', label: 'Original' },
                          { id: 'plays', label: 'Más escuchadas' },
                          { id: 'title', label: 'Título A–Z' },
                          { id: 'artist', label: 'Artista' },
                          { id: 'duration', label: 'Duración' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setViewSort(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            viewSort === opt.id
                              ? 'bg-white/12 border-white/25 text-white'
                              : 'bg-[#111115] border-white/[0.08] text-[#B3B3BE] hover:text-white hover:border-white/20'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {isSelectedPlaylistEditable && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[#848491] mr-1 flex items-center gap-1.5">
                        <ArrowUpDown className="h-3.5 w-3.5" />
                        <span>Ordenar lista:</span>
                      </span>
                      <button
                        type="button"
                        disabled={
                          draftTracks.length < 2 || isEditingBlockedByFilter
                        }
                        onClick={() => applyQuickSort('title')}
                        className="px-3 py-1.5 rounded-lg bg-[#111115] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                      >
                        Título A–Z
                      </button>
                      <button
                        type="button"
                        disabled={
                          draftTracks.length < 2 || isEditingBlockedByFilter
                        }
                        onClick={() => applyQuickSort('artist')}
                        className="px-3 py-1.5 rounded-lg bg-[#111115] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                      >
                        Por artista
                      </button>
                      <button
                        type="button"
                        disabled={
                          draftTracks.length < 2 || isEditingBlockedByFilter
                        }
                        onClick={() => applyQuickSort('duration')}
                        className="px-3 py-1.5 rounded-lg bg-[#111115] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                      >
                        Por duración
                      </button>
                      <button
                        type="button"
                        disabled={
                          draftTracks.length < 2 || isEditingBlockedByFilter
                        }
                        onClick={() => applyQuickSort('reverse')}
                        className="px-3 py-1.5 rounded-lg bg-[#111115] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                      >
                        Invertir
                      </button>
                      <button
                        type="button"
                        disabled={
                          draftTracks.length < 2 || isEditingBlockedByFilter
                        }
                        onClick={() => applyQuickSort('shuffle')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111115] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                      >
                        <Shuffle className="h-3 w-3" />
                        <span>Mezclar orden</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Master Collection Smart Lists & Duplicate / Error Scanner */}
                {selectedPlaylist.isSystemMaster && draftTracks.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#111115] border border-white/[0.07] px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: `Todas (${draftTracks.length})` },
                          { id: 'most_played', label: 'Más escuchadas' },
                          { id: 'short', label: 'Cortas (<3m)' },
                          { id: 'long', label: 'Largas (≥5m)' },
                          {
                            id: 'duplicates',
                            label: `Duplicados (${duplicateScan.totalExtras})`,
                          },
                          {
                            id: 'unavailable',
                            label: `Con error (${unavailableInCurrentCount})`,
                          },
                        ] as const
                      ).map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setMasterSmartFilter(chip.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                            masterSmartFilter === chip.id
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                              : 'bg-white/[0.04] text-[#9E9EAB] hover:text-white border border-transparent'
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {duplicateScan.totalExtras > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleCleanMasterDuplicates()}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[11px] font-medium text-amber-200 whitespace-nowrap transition-colors"
                        >
                          Limpiar {duplicateScan.totalExtras} duplicados
                        </button>
                      )}
                      {unavailableInCurrentCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleCleanMasterUnavailable()}
                          className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/35 text-[11px] font-medium text-red-200 whitespace-nowrap transition-colors"
                        >
                          Quitar {unavailableInCurrentCount} con error
                        </button>
                      )}
                      {Object.keys(unavailableMap).length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setUnavailableMap(clearAllUnavailableVideos());
                            showToast(
                              'info',
                              'Se reinició el registro local de videos con error.'
                            );
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] text-[#8E8E9B] hover:text-white whitespace-nowrap"
                        >
                          Reset errores
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Unsaved Order Banner */}
                {orderChangesCount > 0 && isSelectedPlaylistEditable && (
                  <div className="rounded-2xl bg-[#16161D] border border-[#FF3B4E]/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-sm text-white">
                      Tienes{' '}
                      <strong className="font-semibold tabular-nums">
                        {orderChangesCount}
                      </strong>{' '}
                      {orderChangesCount === 1
                        ? 'cambio de orden pendiente'
                        : 'cambios de orden pendientes'}{' '}
                      por sincronizar con YouTube.
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDraftTracks(savedTracks)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#B3B3BE] hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Descartar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSaveOrderOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Guardar orden en YouTube</span>
                      </button>
                    </div>
                  </div>
                )}

                {isEditingBlockedByFilter && isSelectedPlaylistEditable && (
                  <p className="text-xs text-[#9898A6]">
                    Limpia el buscador de la lista para arrastrar o reordenar las
                    canciones.
                  </p>
                )}

                {/* Tracklist Table */}
                {tracksError ? (
                  <div className="rounded-2xl bg-red-500/10 border border-red-500/25 p-5 flex items-center justify-between gap-4">
                    <p className="text-sm text-red-200">{tracksError}</p>
                    <button
                      type="button"
                      onClick={() => loadTracks(selectedPlaylist.id, token || undefined)}
                      className="px-3.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-medium text-white whitespace-nowrap shrink-0"
                    >
                      Reintentar
                    </button>
                  </div>
                ) : isLoadingTracks ? (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#111115] divide-y divide-white/[0.05]">
                    {Array.from({ length: 7 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-4 px-4 py-3 animate-pulse"
                      >
                        <div className="h-4 w-5 rounded bg-white/8" />
                        <div className="h-10 w-10 rounded-lg bg-white/8 shrink-0" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3.5 w-2/5 rounded bg-white/8" />
                          <div className="h-3 w-1/4 rounded bg-white/6" />
                        </div>
                        <div className="h-3 w-10 rounded bg-white/6" />
                      </div>
                    ))}
                  </div>
                ) : filteredTracks.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-12 text-center space-y-4">
                    {selectedPlaylist.isSystemMaster ? (
                      <Layers className="h-8 w-8 text-emerald-400 mx-auto" />
                    ) : (
                      <Music className="h-8 w-8 text-[#737380] mx-auto" />
                    )}
                    <div className="space-y-1">
                      <p className="text-base font-medium text-white">
                        {draftTracks.length === 0
                          ? selectedPlaylist.isSystemMaster
                            ? 'Tu Colección maestra aún está vacía'
                            : 'Esta playlist está vacía'
                          : 'No hay canciones que coincidan'}
                      </p>
                      <p className="text-xs text-[#8E8E9B]">
                        {draftTracks.length === 0
                          ? selectedPlaylist.isSystemMaster
                            ? 'Escanea todas tus playlists y Tus Me Gusta (modo Flexible) para reunirlas en una sola lista local permanente.'
                            : 'Agrega canciones desde YouTube Music para empezar a escuchar y ordenar tu lista.'
                          : 'Prueba borrando el texto del filtro.'}
                      </p>
                    </div>
                    {draftTracks.length === 0 && selectedPlaylist.isSystemMaster && (
                      <button
                        type="button"
                        onClick={() => setMasterModalOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-emerald-300" />
                        <span>Escanear playlists ahora</span>
                      </button>
                    )}
                    {draftTracks.length === 0 && isSelectedPlaylistEditable && (
                      <button
                        type="button"
                        onClick={() => setAddTracksOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Añadir primera canción</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#111115] overflow-hidden">
                    <div className="grid grid-cols-[auto_40px_1fr_auto_auto] items-center gap-3 px-4 py-3 border-b border-white/[0.07] text-[11px] font-medium text-[#7E7E8B]">
                      <span className="w-6" aria-hidden="true" />
                      <span className="text-center">#</span>
                      <span>Canción</span>
                      <span className="hidden sm:block text-right pr-2">
                        Duración
                      </span>
                      <span className="text-right pr-1">
                        {isSelectedPlaylistEditable ? 'Orden / Quitar' : ''}
                      </span>
                    </div>

                    <div className="divide-y divide-white/[0.04]">
                      {filteredTracks.slice(0, visibleTrackLimit).map((track, idx) => {
                        const isMarkedError = Boolean(
                          track.videoId && unavailableMap[track.videoId]
                        );
                        const isCurrent =
                          currentTrack?.id === track.id &&
                          currentTrack?.videoId === track.videoId;
                        const isDragging = draggedIndex === idx;
                        const isDragTarget =
                          dragOverIndex === idx &&
                          draggedIndex !== null &&
                          draggedIndex !== idx;
                        const canDrag =
                          isSelectedPlaylistEditable &&
                          !isEditingBlockedByFilter;

                        return (
                          <div
                            key={track.id}
                            draggable={canDrag}
                            onDragStart={() => canDrag && setDraggedIndex(idx)}
                            onDragOver={(e) => {
                              if (!canDrag) return;
                              e.preventDefault();
                              if (dragOverIndex !== idx) setDragOverIndex(idx);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (canDrag && draggedIndex !== null) {
                                moveTrack(draggedIndex, idx);
                              }
                              setDraggedIndex(null);
                              setDragOverIndex(null);
                            }}
                            onDragEnd={() => {
                              setDraggedIndex(null);
                              setDragOverIndex(null);
                            }}
                            className={`group grid grid-cols-[auto_40px_1fr_auto_auto] items-center gap-3 px-4 py-2.5 transition-colors ${
                              isDragging ? 'opacity-40' : ''
                            } ${
                              isDragTarget
                                ? 'bg-[#FF3B4E]/12 border-t border-[#FF3B4E]'
                                : isCurrent
                                ? 'bg-[#FF3B4E]/[0.07]'
                                : 'hover:bg-white/[0.035]'
                            }`}
                          >
                            {/* Drag Handle */}
                            <div
                              className={`w-6 flex items-center justify-center ${
                                !canDrag
                                  ? 'text-white/10'
                                  : 'text-[#636370] hover:text-white cursor-grab active:cursor-grabbing'
                              }`}
                              title={
                                canDrag
                                  ? 'Arrastra para reordenar'
                                  : isEditingBlockedByFilter
                                  ? 'Limpia el filtro para reordenar'
                                  : 'Lista de solo lectura'
                              }
                            >
                              {isSelectedPlaylistEditable && (
                                <GripVertical className="h-4 w-4" />
                              )}
                            </div>

                            {/* Track Index / Live Equalizer / Play Trigger */}
                            <div className="flex items-center justify-center">
                              <button
                                type="button"
                                disabled={track.isUnavailable}
                                onClick={() =>
                                  playTrackFromList(
                                    track,
                                    draftTracks.filter((t) => !t.isUnavailable)
                                  )
                                }
                                aria-label={
                                  isCurrent && isPlaying
                                    ? `Pausar ${track.title}`
                                    : `Reproducir ${track.title}`
                                }
                                className="h-8 w-8 rounded-md flex items-center justify-center text-xs font-[var(--font-mono)] tabular-nums text-[#8E8E9B] hover:text-white disabled:opacity-40"
                              >
                                {isCurrent && isPlaying ? (
                                  <>
                                    <div
                                      className="flex group-hover:hidden items-end gap-0.5 h-3.5"
                                      aria-label="Reproduciendo"
                                    >
                                      <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-1" />
                                      <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-2" />
                                      <span className="w-0.5 h-full bg-[#FF3B4E] rounded-full eq-bar-3" />
                                    </div>
                                    <Pause className="h-4 w-4 hidden group-hover:block text-[#FF3B4E] fill-[#FF3B4E]" />
                                  </>
                                ) : (
                                  <>
                                    <span
                                      className={`group-hover:hidden ${
                                        isCurrent
                                          ? 'text-[#FF3B4E] font-semibold'
                                          : ''
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                    <Play className="h-4 w-4 hidden group-hover:block text-white fill-white" />
                                  </>
                                )}
                              </button>
                            </div>

                            {/* Cover + Title + Artist */}
                            <button
                              type="button"
                              disabled={track.isUnavailable}
                              onClick={() =>
                                playTrackFromList(
                                  track,
                                  draftTracks.filter((t) => !t.isUnavailable)
                                )
                              }
                              className="flex items-center gap-3 min-w-0 text-left disabled:cursor-not-allowed"
                            >
                              <img
                                src={track.thumbnailUrl || EMPTY_PLAYLIST_COVER}
                                alt={track.title}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 rounded-lg object-cover bg-[#181820] border border-white/[0.06] shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-sm font-medium truncate ${
                                    track.isUnavailable
                                      ? 'text-[#636370] italic'
                                      : isCurrent
                                      ? 'text-[#FF5263]'
                                      : 'text-[#F4F4F6]'
                                  }`}
                                >
                                  {track.title}
                                </p>
                                <p className="text-xs text-[#8E8E9B] truncate">
                                  {track.artist}
                                  {isMarkedError ? ' · Video no disponible' : ''}
                                </p>
                              </div>
                            </button>

                            {/* Duration */}
                            <span className="hidden sm:block text-xs font-[var(--font-mono)] text-[#8E8E9B] tabular-nums text-right pr-2">
                              {track.durationFormatted}
                            </span>

                            {/* Add to Queue + Liked Exceptions + Move Up/Down + Remove */}
                            <div className="flex items-center justify-end gap-1">
                              {selectedPlaylist.isSystemLikes && track.videoId && (
                                <>
                                  {likedFilterMode === 'all' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const isInc =
                                          likedExceptions[track.videoId] ===
                                          'include';
                                        const next = setLikedException(
                                          track.videoId,
                                          isInc ? null : 'include'
                                        );
                                        setLikedExceptions(next);
                                        invalidateLikedDerivedCaches();
                                        showToast(
                                          'info',
                                          isInc
                                            ? 'Se quitó la excepción de «siempre incluir».'
                                            : `«${track.title}» siempre aparecerá en Solo canciones / Flexible.`
                                        );
                                      }}
                                      title={
                                        likedExceptions[track.videoId] ===
                                        'include'
                                          ? 'Quitar de siempre incluir'
                                          : 'Siempre incluir en Solo canciones / Flexible'
                                      }
                                      className={`p-1.5 rounded-md transition-colors ${
                                        likedExceptions[track.videoId] ===
                                        'include'
                                          ? 'text-emerald-400 bg-emerald-500/15'
                                          : 'text-[#8E8E9B] hover:bg-white/8 hover:text-emerald-300'
                                      }`}
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const isExc =
                                        likedExceptions[track.videoId] ===
                                        'exclude';
                                      const next = setLikedException(
                                        track.videoId,
                                        isExc ? null : 'exclude'
                                      );
                                      setLikedExceptions(next);
                                      invalidateLikedDerivedCaches();
                                      if (
                                        !isExc &&
                                        likedFilterMode !== 'all'
                                      ) {
                                        loadTracks(
                                          '__LIKED__',
                                          token || undefined,
                                          likedFilterMode
                                        );
                                      }
                                      showToast(
                                        'info',
                                        isExc
                                          ? `«${track.title}» volvió a mostrarse en tus filtros.`
                                          : `«${track.title}» oculta en Solo canciones / Flexible.`
                                      );
                                    }}
                                    title={
                                      likedExceptions[track.videoId] ===
                                      'exclude'
                                        ? 'Restaurar en filtros de música'
                                        : 'Ocultar en Solo canciones / Flexible'
                                    }
                                    className={`p-1.5 rounded-md transition-colors ${
                                      likedExceptions[track.videoId] ===
                                      'exclude'
                                        ? 'text-amber-400 bg-amber-500/15'
                                        : 'text-[#8E8E9B] hover:bg-white/8 hover:text-amber-300'
                                    }`}
                                  >
                                    <EyeOff className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              {!track.isUnavailable && track.videoId && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToQueue(track)}
                                  title="Añadir a la cola"
                                  aria-label={`Añadir ${track.title} a la cola`}
                                  className="p-1.5 rounded-md text-[#8E8E9B] hover:bg-white/8 hover:text-white transition-colors"
                                >
                                  <ListPlus className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {isSelectedPlaylistEditable && (
                                <>
                                  <button
                                    type="button"
                                    disabled={
                                      isEditingBlockedByFilter || idx === 0
                                    }
                                    onClick={() => moveTrack(idx, idx - 1)}
                                    title="Subir una posición"
                                    aria-label="Subir una posición"
                                    className="p-1.5 rounded-md text-[#8E8E9B] hover:bg-white/8 hover:text-white disabled:opacity-25 transition-colors"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      isEditingBlockedByFilter ||
                                      idx === draftTracks.length - 1
                                    }
                                    onClick={() => moveTrack(idx, idx + 1)}
                                    title="Bajar una posición"
                                    aria-label="Bajar una posición"
                                    className="p-1.5 rounded-md text-[#8E8E9B] hover:bg-white/8 hover:text-white disabled:opacity-25 transition-colors"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setTrackToRemove(track)}
                                    title="Quitar de la playlist"
                                    aria-label={`Quitar ${track.title} de la playlist`}
                                    className="p-1.5 rounded-md text-[#8E8E9B] hover:bg-red-500/15 hover:text-red-300 transition-colors"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {filteredTracks.length > visibleTrackLimit && (
                      <div
                        ref={loadMoreSentinelRef}
                        className="px-4 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-xs text-[#8E8E9B]"
                      >
                        <span className="tabular-nums">
                          Mostrando {Math.min(visibleTrackLimit, filteredTracks.length)} de{' '}
                          {filteredTracks.length} canciones
                        </span>
                        <button
                          type="button"
                          onClick={() => setVisibleTrackLimit((v) => v + 100)}
                          className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white font-medium transition-colors"
                        >
                          Mostrar más
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Persistent Player Bar */}
      <YouTubePlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        shuffle={shufflePlay}
        repeatMode={repeatMode}
        hasPrevious={
          queue.length > 0 && (currentQueueIndex > 0 || repeatMode === 'all')
        }
        hasNext={
          queue.length > 0 &&
          (currentQueueIndex < queue.length - 1 ||
            repeatMode === 'all' ||
            shufflePlay ||
            autoQueueEnabled)
        }
        queue={queue}
        currentQueueIndex={currentQueueIndex}
        onSelectQueueTrack={handleSelectQueueTrack}
        onMoveQueueTrack={handleMoveQueueTrack}
        onRemoveQueueTrack={handleRemoveQueueTrack}
        onClearUpcomingQueue={handleClearUpcomingQueue}
        onShuffleUpcomingQueue={handleShuffleUpcomingQueue}
        onRestoreOriginalQueue={
          canRestoreOriginalQueue ? handleRestoreOriginalQueue : undefined
        }
        onPlayStateChange={setIsPlaying}
        onPrevious={handlePreviousTrack}
        onNext={handleNextTrack}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeat={() =>
          setRepeatMode((m) =>
            m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'
          )
        }
        onTrackEnded={handleTrackEnded}
        onPlaybackError={(msg, failingVideoId) => {
          if (failingVideoId) {
            setUnavailableMap(markVideoUnavailable(failingVideoId, msg));
          }
          showToast('error', msg);
        }}
        sleepMode={sleepMode}
        sleepRemainingSec={sleepRemainingSec}
        onSleepTimerChange={(mode, sec) => {
          setSleepMode(mode);
          setSleepRemainingSec(sec);
        }}
        onSleepRemainingTick={setSleepRemainingSec}
        eqBands={eqBands}
        onEqBandsChange={setEqBands}
        karaokeMode={karaokeMode}
        onKaraokeModeChange={setKaraokeMode}
        crossfadeSec={crossfadeSec}
        onCrossfadeSecChange={setCrossfadeSec}
        beatReactiveAura={
          extendedAppearance.beatReactiveAura &&
          !extendedAppearance.reducedMotion &&
          !mobilePrefs.batterySaver
        }
        hasMobileBottomNav={mobilePrefs.showBottomNav}
        wakeLockEnabled={mobilePrefs.wakeLockEnabled}
        onToggleWakeLock={() => {
          const next = !mobilePrefs.wakeLockEnabled;
          handleChangeMobilePrefs({
            ...mobilePrefs,
            wakeLockEnabled: next,
          });
          showToast(
            'info',
            next
              ? 'Pantalla activa encendida mientras escuchas música.'
              : 'Pantalla activa desactivada.'
          );
        }}
        onNotify={(type, text) => showToast(type, text)}
      />

      {/* Thumb-Friendly Fixed Bottom Mobile Navigation Bar */}
      {mobilePrefs.showBottomNav && (
        <nav
          aria-label="Navegación rápida móvil"
          className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[#0E0E13]/95 backdrop-blur-xl border-t border-white/[0.08] sonata-safe-bottom"
        >
          <div className="h-[58px] grid grid-cols-4 items-center px-1">
            {(
              [
                { id: 'home', label: 'Inicio', icon: Home },
                { id: 'library', label: 'Playlists', icon: ListMusic },
                { id: 'local', label: 'Local', icon: HardDrive },
                { id: 'studio', label: 'Estudio', icon: Sliders },
              ] as { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setActiveTab(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 h-full rounded-xl transition-colors ${
                    active
                      ? 'text-[#FF5263]'
                      : 'text-[#8E8E9B] active:text-white'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[10px] font-semibold tracking-tight">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Create / Edit Playlist Modal */}
      <CreateEditPlaylistModal
        open={playlistModal.open}
        mode={playlistModal.mode}
        initialPlaylist={selectedPlaylist}
        isSubmitting={isSavingPlaylistMeta}
        errorMessage={playlistModalError}
        onSubmit={handlePlaylistModalSubmit}
        onClose={() => setPlaylistModal({ open: false, mode: 'create' })}
      />

      {/* Import External Playlist Modal */}
      <ImportPlaylistModal
        open={importModalOpen}
        isLoading={isImportingPlaylist}
        errorMessage={importError}
        onSubmit={handleImportPlaylist}
        onClose={() => setImportModalOpen(false)}
      />

      {/* Export Playlist Backup Modal */}
      <ExportPlaylistModal
        open={exportModalOpen}
        playlist={selectedPlaylist}
        tracks={draftTracks}
        onClose={() => setExportModalOpen(false)}
        onSuccess={(msg) => showToast('info', msg)}
      />

      {/* Add Tracks Drawer */}
      {token && (
        <AddTracksDrawer
          open={addTracksOpen}
          playlist={isSelectedPlaylistEditable ? selectedPlaylist : null}
          token={token}
          onClose={() => setAddTracksOpen(false)}
          onTrackAdded={() => {
            if (selectedPlaylist) {
              invalidatePlaylistCache(selectedPlaylist.id);
              loadTracks(selectedPlaylist.id, token, undefined, true);
              loadLibrary(token, selectedPlaylist.id);
            }
          }}
          onPreviewTrack={(item) =>
            playTrackFromList({ ...item, id: item.videoId }, [
              { ...item, id: item.videoId },
            ])
          }
          onAuthError={handleAuthExpired}
        />
      )}

      {/* Confirm Save Reordered Playlist */}
      <ConfirmDialog
        open={confirmSaveOrderOpen}
        title="¿Guardar nuevo orden en YouTube?"
        description={`Se actualizará la posición de las canciones en «${
          selectedPlaylist?.title || ''
        }» directamente en tu cuenta de YouTube.`}
        details={[
          `Operaciones de reordenamiento: ${orderChangesCount}`,
          `Total de pistas en la lista: ${draftTracks.length}`,
        ]}
        confirmLabel="Guardar orden"
        isLoading={isSavingOrder}
        progress={saveOrderProgress}
        onConfirm={handleConfirmSaveOrder}
        onCancel={() => setConfirmSaveOrderOpen(false)}
      />

      {/* Confirm Clone Read-Only Playlist or Save Temp Mix */}
      <ConfirmDialog
        open={confirmCloneOpen}
        title={
          selectedPlaylist?.isTempMix
            ? `¿Guardar «${selectedPlaylist.title}» como playlist?`
            : '¿Guardar copia editable en tu cuenta?'
        }
        description={
          selectedPlaylist?.isTempMix
            ? `Se guardará «${selectedPlaylist.title}» como una nueva playlist privada en tu cuenta de YouTube con estas ${
                draftTracks.filter((t) => !t.isUnavailable).length
              } canciones.`
            : `Se creará una nueva playlist privada llamada «${
                selectedPlaylist?.title || ''
              } (Copia)» con estas ${
                draftTracks.filter((t) => !t.isUnavailable).length
              } canciones para que puedas editarla y reordenarla libremente.`
        }
        confirmLabel={
          selectedPlaylist?.isTempMix ? 'Guardar playlist' : 'Crear copia'
        }
        isLoading={isCloningPlaylist}
        progress={cloneProgress}
        onConfirm={handleConfirmClonePlaylist}
        onCancel={() => setConfirmCloneOpen(false)}
      />

      {/* Confirm Remove Single Track */}
      <ConfirmDialog
        open={Boolean(trackToRemove)}
        variant="danger"
        title="¿Quitar canción de la playlist?"
        description={`Se eliminará «${
          trackToRemove?.title || ''
        }» de la playlist «${selectedPlaylist?.title || ''}».`}
        confirmLabel="Quitar canción"
        isLoading={isRemovingTrack}
        onConfirm={handleConfirmRemoveTrack}
        onCancel={() => setTrackToRemove(null)}
      />

      {/* Confirm Delete Playlist */}
      <ConfirmDialog
        open={confirmDeletePlaylistOpen}
        variant="danger"
        title="¿Eliminar esta playlist?"
        description={`Esta acción eliminará permanentemente «${
          selectedPlaylist?.title || ''
        }» de tu cuenta de YouTube. No se puede deshacer.`}
        details={
          selectedPlaylist
            ? [
                `Playlist: ${selectedPlaylist.title}`,
                `Canciones: ${selectedPlaylist.itemCount}`,
              ]
            : undefined
        }
        confirmLabel="Eliminar playlist"
        isLoading={isDeletingPlaylist}
        onConfirm={handleConfirmDeletePlaylist}
        onCancel={() => setConfirmDeletePlaylistOpen(false)}
      />

      {/* Confirm Add Track from Explore Tab */}
      <ConfirmDialog
        open={Boolean(pendingExploreAdd)}
        title="¿Añadir canción a la playlist?"
        description={`Se agregará «${
          pendingExploreAdd?.title || ''
        }» a la lista «${exploreTargetPlaylist?.title || ''}».`}
        confirmLabel="Añadir canción"
        isLoading={isAddingExploreTrack}
        onConfirm={handleConfirmExploreAdd}
        onCancel={() => setPendingExploreAdd(null)}
      />

      {/* Spacious Visual Playlist Selector Modal */}
      <PlaylistSelectorModal
        open={playlistSelectorOpen}
        playlists={allSidebarPlaylists}
        selectedPlaylistId={selectedPlaylistId}
        shufflingPlaylistId={shufflingPlaylistId}
        onSelectPlaylist={(id) => {
          setActiveTab('library');
          setSelectedPlaylistId(id);
        }}
        onShufflePlaylist={handleShufflePlaylist}
        onCreatePlaylist={() => {
          setPlaylistModalError(null);
          setPlaylistModal({ open: true, mode: 'create' });
        }}
        onImportPlaylist={() => {
          setImportError(null);
          setImportModalOpen(true);
        }}
        onClose={() => setPlaylistSelectorOpen(false)}
      />

      {/* Per-User Appearance & Widgets Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        preferences={userPrefs}
        extendedAppearance={extendedAppearance}
        savedThemes={savedThemes}
        dynamicAccentHex={dynamicAccentHex}
        homePreferences={homePrefs}
        autoQueueEnabled={autoQueueEnabled}
        floatingWidgetIds={floatingWidgetIds}
        likedExceptionsCount={likedExceptionsCount}
        userEmail={user?.email}
        isSignedIn={Boolean(user && user.emailVerified)}
        isSavingCloud={isSavingPrefsCloud}
        onChangePreferences={handleChangePreferences}
        onChangeExtendedAppearance={handleChangeExtendedAppearance}
        onSaveCurrentTheme={handleSaveCurrentTheme}
        onApplySavedTheme={handleApplySavedTheme}
        onDeleteSavedTheme={handleDeleteSavedTheme}
        onImportSavedTheme={handleImportSavedTheme}
        onShareTheme={(theme) => setShareThemeTarget(theme)}
        onOpenZenMode={() => setZenOpen(true)}
        onChangeHomePreferences={handleChangeHomePreferences}
        onChangeAutoQueue={(enabled) => {
          setAutoQueueEnabled(enabled);
          saveAutoQueueEnabled(enabled);
        }}
        onChangeFloatingWidgetIds={(ids) => {
          setFloatingWidgetIds(ids);
          saveFloatingWidgetIds(ids);
        }}
        onClearLikedExceptions={() => {
          clearLikedExceptions();
          setLikedExceptions({});
          invalidateLikedDerivedCaches();
          if (selectedPlaylist?.isSystemLikes) {
            loadTracks('__LIKED__', token || undefined, likedFilterMode);
          }
          showToast('info', 'Excepciones de «Tus Me Gusta» eliminadas.');
        }}
        onResetPreferences={handleResetPreferences}
        onOpenSecretDisc={() => setSecretDiscOpen(true)}
        onNotify={(type, text) => showToast(type, text)}
        onBackupRestored={() => {
          const uid = user?.uid || null;
          const nextPrefs = loadLocalPreferences(uid);
          const nextExt = loadExtendedAppearance(uid);
          setUserPrefs(nextPrefs);
          setExtendedAppearance(nextExt);
          setSavedThemes(loadSavedUserThemes(uid));
          applyPreferencesToDocument(nextPrefs);
          applyExtendedAppearanceToDocument(nextExt, nextPrefs.accentHex, dynamicAccentHex);
          setHomePrefs(loadHomeDesktopPrefs(uid));
          setAutoQueueEnabled(loadAutoQueueEnabled());
          setFloatingWidgetIds(loadFloatingWidgetIds());
          setLikedExceptions(loadLikedExceptions());
          invalidateLikedDerivedCaches();
          try {
            const savedMode = window.localStorage.getItem(
              'sonata_liked_filter_mode_v1'
            );
            if (
              savedMode === 'music' ||
              savedMode === 'flexible' ||
              savedMode === 'all'
            ) {
              setLikedFilterMode(savedMode);
            }
          } catch {
            // ignore
          }
        }}
        mobilePrefs={mobilePrefs}
        onChangeMobilePrefs={handleChangeMobilePrefs}
        onOpenGamingMode={() => setGamingModeOpen(true)}
        onOpenDriveMode={() => setDriveModeOpen(true)}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Hidden Silver & Gold Sonata Disc User Number + Creator Special Notes Modal */}
      <SecretUserDiscModal
        open={secretDiscOpen}
        user={user}
        isCreator={isCreator}
        initialEntry={userDirectoryEntry}
        onEntryUpdated={(entry) => setUserDirectoryEntry(entry)}
        onClose={() => setSecretDiscOpen(false)}
      />

      {/* Compact Floating Mini-Widgets Dock when scrolling down */}
      <FloatingWidgetsDock
        userId={user?.uid}
        enabledIds={floatingWidgetIds}
        hasPlayerBar={Boolean(currentTrack)}
        hasMobileBottomNav={mobilePrefs.showBottomNav}
        sleepMode={sleepMode}
        sleepRemainingSec={sleepRemainingSec}
        eqBands={eqBands}
        karaokeMode={karaokeMode}
        onEqBandsChange={setEqBands}
        onToggleKaraoke={() => setKaraokeMode((k) => !k)}
        onPlayTrack={(track, q) => playTrackFromList(track, q)}
        onOpenWidgetsSettings={() => {
          setSettingsInitialTab('widgets');
          setSettingsOpen(true);
        }}
      />

      {/* Master Collection Update Choice Modal (Merge New vs Replace All) */}
      <MasterCollectionModal
        open={masterModalOpen}
        existingCount={masterSnapshot?.tracks.length || 0}
        playlistCount={playlists.length + importedPlaylists.length}
        isUpdating={isUpdatingMaster}
        progressText={masterProgressText}
        onConfirm={handleRunMasterUpdate}
        onCancel={() => !isUpdatingMaster && setMasterModalOpen(false)}
      />

      {/* Discreet PWA Update Banner */}
      <PwaUpdateBanner hasPlayerBar={Boolean(currentTrack)} />

      {/* Optional Zen Focus Overlay */}
      <ZenFocusOverlay
        open={zenOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        hasPrevious={
          queue.length > 0 && (currentQueueIndex > 0 || repeatMode === 'all')
        }
        hasNext={
          queue.length > 0 &&
          (currentQueueIndex < queue.length - 1 ||
            repeatMode === 'all' ||
            shufflePlay ||
            autoQueueEnabled)
        }
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onPrevious={handlePreviousTrack}
        onNext={handleNextTrack}
        onClose={() => setZenOpen(false)}
      />

      {/* Optional Share Theme QR & Link Modal */}
      <ShareThemeModal
        theme={shareThemeTarget}
        onClose={() => setShareThemeTarget(null)}
        onNotify={(type, text) => showToast(type, text)}
      />

      {/* Optional Gaming Mode (Low-CPU / Split-Screen Friendly) */}
      <GamingModeOverlay
        open={gamingModeOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        shuffle={shufflePlay}
        hasPrevious={
          queue.length > 0 && (currentQueueIndex > 0 || repeatMode === 'all')
        }
        hasNext={
          queue.length > 0 &&
          (currentQueueIndex < queue.length - 1 ||
            repeatMode === 'all' ||
            shufflePlay ||
            autoQueueEnabled)
        }
        eqBands={eqBands}
        quickPlaylists={allSidebarPlaylists.slice(0, 8).map((p) => ({
          id: p.id,
          title: p.title,
          itemCount: p.itemCount,
        }))}
        activePlaylistId={selectedPlaylistId}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onPrevious={handlePreviousTrack}
        onNext={handleNextTrack}
        onToggleShuffle={handleToggleShuffle}
        onToggleMute={() => {
          window.dispatchEvent(
            new CustomEvent('sonata-player-cmd', { detail: { type: 'toggleMute' } })
          );
        }}
        onSelectEqPreset={(bands, label) => {
          setEqBands(bands);
          showToast('info', `Perfil EQ aplicado: ${label}.`);
        }}
        onSelectPlaylist={(plId) => {
          const found = allSidebarPlaylists.find((p) => p.id === plId);
          setActiveTab('library');
          setSelectedPlaylistId(plId);
          if (found) {
            void handleShufflePlaylist(found);
          }
        }}
        onSwitchToDriveMode={() => {
          setGamingModeOpen(false);
          setDriveModeOpen(true);
        }}
        onClose={() => setGamingModeOpen(false)}
      />

      {/* Optional High-Contrast Auto / Desk Mode */}
      <DriveModeOverlay
        open={driveModeOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        hasPrevious={
          queue.length > 0 && (currentQueueIndex > 0 || repeatMode === 'all')
        }
        hasNext={
          queue.length > 0 &&
          (currentQueueIndex < queue.length - 1 ||
            repeatMode === 'all' ||
            shufflePlay ||
            autoQueueEnabled)
        }
        quickPlaylists={allSidebarPlaylists.slice(0, 6).map((p) => ({
          id: p.id,
          title: p.title,
          itemCount: p.itemCount,
        }))}
        activePlaylistId={selectedPlaylistId}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onPrevious={handlePreviousTrack}
        onNext={handleNextTrack}
        onSelectPlaylist={(plId) => {
          const found = allSidebarPlaylists.find((p) => p.id === plId);
          setActiveTab('library');
          setSelectedPlaylistId(plId);
          if (found) {
            void handleShufflePlaylist(found);
          }
        }}
        onSwitchToGamingMode={() => {
          setDriveModeOpen(false);
          setGamingModeOpen(true);
        }}
        onClose={() => setDriveModeOpen(false)}
      />

      {/* Optional Playlist QR / NFC Quick-Launch Modal */}
      <PlaylistQrModal
        playlist={playlistQrTarget}
        onClose={() => setPlaylistQrTarget(null)}
        onNotify={(type, text) => showToast(type, text)}
      />

      {/* Optional Gemini Online Assistant Quick Modal */}
      {assistantDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 sonata-backdrop-enter"
          onClick={() => setAssistantDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Asistente Gemini"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0F0F14] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#FF5263]" />
                <h2 className="text-sm font-semibold text-white">
                  Control por órdenes · Gemini
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAssistantDrawerOpen(false)}
                aria-label="Cerrar Asistente Gemini"
                className="p-1.5 rounded-lg text-[#9898A6] hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <GeminiAssistantWidget
              playlists={allSidebarPlaylists}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              activeTab={activeTab}
              onExecuteAction={handleExecuteAssistantAction}
              onNotify={showToast}
            />
          </div>
        </div>
      )}
    </div>
  );
}
