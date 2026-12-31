import { formatSeconds } from './youtube';

export interface LocalTrack {
  id: string;
  title: string;
  artist: string;
  folderName: string;
  fileName: string;
  fileSizeBytes: number;
  durationSeconds: number;
  durationFormatted: string;
  objectUrl: string;
  bpm?: number;
  savedOffline?: boolean;
}

const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.aac',
  '.flac',
  '.wav',
  '.ogg',
  '.opus',
  '.webm',
]);

function isAudioFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  const dotIdx = file.name.lastIndexOf('.');
  if (dotIdx === -1) return false;
  return AUDIO_EXTENSIONS.has(file.name.slice(dotIdx).toLowerCase());
}

function parseArtistAndTitle(fileName: string): {
  title: string;
  artist: string;
} {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '').trim();
  const cleaned = withoutExt.replace(/^\d{1,3}[\s._-]+/, '').trim();
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0) {
    return {
      artist: cleaned.slice(0, dashIdx).trim(),
      title: cleaned.slice(dashIdx + 3).trim() || cleaned,
    };
  }
  return {
    artist: 'Archivo local',
    title: cleaned || withoutExt,
  };
}

function readAudioDuration(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';

    const cleanup = () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.src = '';
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      resolve(0);
    }, 2500);

    audio.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      cleanup();
      resolve(dur);
    };

    audio.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      resolve(0);
    };

    audio.src = objectUrl;
  });
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${mb.toFixed(1)} MB`;
}

export async function loadLocalAudioFiles(
  fileList: FileList | File[]
): Promise<{
  tracks: LocalTrack[];
  rootFolderName: string;
  fileBlobs: Map<string, Blob>;
}> {
  const files = Array.from(fileList).filter(isAudioFile);
  let rootFolderName = 'Carpeta local';

  if (files.length > 0) {
    const firstRel = (files[0] as File & { webkitRelativePath?: string })
      .webkitRelativePath;
    if (firstRel && firstRel.includes('/')) {
      rootFolderName = firstRel.split('/')[0];
    }
  }

  const fileBlobs = new Map<string, Blob>();
  const tracks: LocalTrack[] = files.map((file, idx) => {
    const relPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name;
    const parts = relPath.split('/');
    const folderName =
      parts.length > 1 ? parts.slice(0, -1).join(' / ') : rootFolderName;
    const { title, artist } = parseArtistAndTitle(file.name);
    const objectUrl = URL.createObjectURL(file);
    const id = `local_${Date.now()}_${idx}_${file.name.replace(/\W+/g, '')}_${file.size}`;
    fileBlobs.set(id, file);

    return {
      id,
      title,
      artist,
      folderName,
      fileName: file.name,
      fileSizeBytes: file.size,
      durationSeconds: 0,
      durationFormatted: '--:--',
      objectUrl,
    };
  });

  tracks.sort((a, b) =>
    a.fileName.localeCompare(b.fileName, 'es', { numeric: true })
  );

  const batchSize = 8;
  for (let i = 0; i < tracks.length; i += batchSize) {
    const slice = tracks.slice(i, i + batchSize);
    await Promise.all(
      slice.map(async (track) => {
        const secs = await readAudioDuration(track.objectUrl);
        track.durationSeconds = secs;
        track.durationFormatted = secs > 0 ? formatSeconds(secs) : '--:--';
      })
    );
  }

  return { tracks, rootFolderName, fileBlobs };
}

export function revokeLocalTracks(tracks: LocalTrack[]) {
  for (const t of tracks) {
    try {
      URL.revokeObjectURL(t.objectUrl);
    } catch {
      // ignore
    }
  }
}
