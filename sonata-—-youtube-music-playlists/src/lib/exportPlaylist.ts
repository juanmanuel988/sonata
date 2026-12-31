import { PlaylistTrack, YouTubePlaylist } from './youtube';

export type ExportFormat = 'm3u' | 'csv' | 'json';

export function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'playlist'
  );
}

function escapeCsvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildPlaylistExportContent(
  playlist: YouTubePlaylist,
  tracks: PlaylistTrack[],
  format: ExportFormat
): { content: string; extension: string; mimeType: string } {
  const validTracks = tracks.filter((t) => !t.isUnavailable && t.videoId);

  if (format === 'm3u') {
    const lines = ['#EXTM3U', `#PLAYLIST:${playlist.title}`];
    for (const track of validTracks) {
      const secs = Math.max(-1, Math.round(track.durationSeconds || -1));
      lines.push(`#EXTINF:${secs},${track.artist} - ${track.title}`);
      lines.push(`https://music.youtube.com/watch?v=${track.videoId}`);
    }
    return {
      content: lines.join('\n'),
      extension: 'm3u8',
      mimeType: 'audio/x-mpegurl;charset=utf-8',
    };
  }

  if (format === 'csv') {
    const header = [
      'Posicion',
      'Titulo',
      'Artista',
      'Duracion',
      'URL YouTube Music',
      'URL YouTube',
    ].join(',');
    const rows = validTracks.map((t, idx) =>
      [
        String(idx + 1),
        escapeCsvCell(t.title),
        escapeCsvCell(t.artist),
        escapeCsvCell(t.durationFormatted),
        escapeCsvCell(`https://music.youtube.com/watch?v=${t.videoId}`),
        escapeCsvCell(`https://www.youtube.com/watch?v=${t.videoId}`),
      ].join(',')
    );
    return {
      content: '\uFEFF' + [header, ...rows].join('\n'),
      extension: 'csv',
      mimeType: 'text/csv;charset=utf-8',
    };
  }

  const payload = {
    playlist: {
      id: playlist.id,
      title: playlist.title,
      description: playlist.description,
      exportedAt: new Date().toISOString(),
      trackCount: validTracks.length,
    },
    tracks: validTracks.map((t, idx) => ({
      position: idx + 1,
      title: t.title,
      artist: t.artist,
      durationSeconds: t.durationSeconds,
      durationFormatted: t.durationFormatted,
      videoId: t.videoId,
      youtubeMusicUrl: `https://music.youtube.com/watch?v=${t.videoId}`,
      youtubeUrl: `https://www.youtube.com/watch?v=${t.videoId}`,
    })),
  };

  return {
    content: JSON.stringify(payload, null, 2),
    extension: 'json',
    mimeType: 'application/json;charset=utf-8',
  };
}

export function triggerBrowserFileDownload(
  filename: string,
  content: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<{
    name: string;
    getFileHandle: (
      name: string,
      options?: { create?: boolean }
    ) => Promise<{
      createWritable: () => Promise<{
        write: (data: string) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  }>;
}

export async function saveExportToFolderOrDownload(
  playlist: YouTubePlaylist,
  tracks: PlaylistTrack[],
  format: ExportFormat,
  preferFolderPicker: boolean
): Promise<{ method: 'folder' | 'download'; filename: string; folderName?: string }> {
  const { content, extension, mimeType } = buildPlaylistExportContent(
    playlist,
    tracks,
    format
  );
  const filename = `${sanitizeFilename(playlist.title)}.${extension}`;

  const pickerWin = window as DirectoryPickerWindow;
  if (preferFolderPicker && typeof pickerWin.showDirectoryPicker === 'function') {
    try {
      const dirHandle = await pickerWin.showDirectoryPicker({
        mode: 'readwrite',
        startIn: 'music',
      });
      const fileHandle = await dirHandle.getFileHandle(filename, {
        create: true,
      });
      const writable = await fileHandle.createWritable();
      await writable.write(content);
      await writable.close();
      return { method: 'folder', filename, folderName: dirHandle.name };
    } catch (err) {
      // If user explicitly cancelled the folder picker, propagate cancellation
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Cross-origin iframe or restricted File System API -> fallback to standard download
    }
  }

  triggerBrowserFileDownload(filename, content, mimeType);
  return { method: 'download', filename };
}
