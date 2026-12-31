export type AssistantActionType =
  | 'play'
  | 'pause'
  | 'toggle_play'
  | 'next'
  | 'previous'
  | 'toggle_shuffle'
  | 'toggle_mute'
  | 'toggle_karaoke'
  | 'open_tab'
  | 'open_playlist'
  | 'shuffle_playlist'
  | 'open_mode'
  | 'close_modes'
  | 'set_eq'
  | 'set_theme'
  | 'set_sleep_timer';

export interface AssistantAction {
  type: AssistantActionType;
  value?: string;
  minutes?: number;
}

export interface AssistantContextPayload {
  playlists: { id: string; title: string }[];
  currentTrackTitle?: string;
  currentTrackArtist?: string;
  activeTab?: string;
  isPlaying?: boolean;
}

export interface AssistantResponse {
  reply: string;
  actions: AssistantAction[];
}

export const ASSISTANT_EQ_PRESETS: Record<
  string,
  { label: string; bands: [number, number, number, number, number] }
> = {
  flat: { label: 'Plano', bands: [0, 0, 0, 0, 0] },
  steps: { label: 'Pasos / Detalles', bands: [-2, -1, 3, 6, 4] },
  epic: { label: 'Ambiente Épico', bands: [6, 3, -1, 2, 4] },
  voice: { label: 'Voz / Discord', bands: [-4, 1, 6, 4, 0] },
  bass: { label: 'Bass Boost', bands: [8, 4, 0, 1, 2] },
  vocal: { label: 'Voz clara', bands: [-2, 1, 5, 4, 2] },
  night: { label: 'Noche', bands: [3, 1, -2, -2, -4] },
};

const TAB_LABELS: Record<string, string> = {
  home: 'Inicio',
  library: 'Playlists',
  local: 'Música local',
  studio: 'Estudio',
};

const MODE_LABELS: Record<string, string> = {
  gaming: 'Modo Videojuegos',
  drive: 'Modo Auto / Escritorio',
  zen: 'Modo Zen',
};

const THEME_LABELS: Record<string, string> = {
  lore_engine: 'Lore Engine',
  oled: 'Negro OLED',
  light: 'Papel Claro',
  preset: 'Tema estándar',
};

export function describeAssistantAction(
  action: AssistantAction,
  playlistMap?: Map<string, string>
): string {
  switch (action.type) {
    case 'play':
      return 'Reproducir';
    case 'pause':
      return 'Pausar';
    case 'toggle_play':
      return 'Reproducir / pausar';
    case 'next':
      return 'Siguiente canción';
    case 'previous':
      return 'Canción anterior';
    case 'toggle_shuffle':
      return 'Alternar aleatorio';
    case 'toggle_mute':
      return 'Silenciar / activar audio';
    case 'toggle_karaoke':
      return 'Alternar Karaoke';
    case 'open_tab':
      return `Abrir ${TAB_LABELS[action.value || ''] || 'sección'}`;
    case 'open_playlist': {
      const name = (action.value && playlistMap?.get(action.value)) || 'playlist';
      return `Abrir «${name}»`;
    }
    case 'shuffle_playlist': {
      const name = (action.value && playlistMap?.get(action.value)) || 'playlist';
      return `Mezclar «${name}»`;
    }
    case 'open_mode':
      return `Activar ${MODE_LABELS[action.value || ''] || 'modo'}`;
    case 'close_modes':
      return 'Cerrar modos activos';
    case 'set_eq': {
      const preset = action.value ? ASSISTANT_EQ_PRESETS[action.value] : undefined;
      return `EQ: ${preset?.label || action.value || 'Plano'}`;
    }
    case 'set_theme':
      return `Paleta: ${THEME_LABELS[action.value || ''] || 'Estándar'}`;
    case 'set_sleep_timer':
      return action.minutes && action.minutes > 0
        ? `Apagado en ${action.minutes} min`
        : 'Apagar temporizador';
    default:
      return 'Acción ejecutada';
  }
}

export async function sendSonataAssistantCommand(
  command: string,
  context: AssistantContextPayload,
  signal?: AbortSignal
): Promise<AssistantResponse> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'El asistente Gemini necesita conexión a internet. Conéctate para enviar órdenes.'
    );
  }

  const trimmed = command.trim();
  if (!trimmed) {
    throw new Error('Escribe una orden antes de enviarla.');
  }

  let response: Response;
  try {
    response = await fetch('/api/sonata-assistant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        command: trimmed,
        context,
      }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      'No se pudo conectar con el servidor de Gemini. Verifica tu red e intenta de nuevo.'
    );
  }

  let data: { reply?: unknown; actions?: unknown; error?: unknown } | null = null;
  try {
    data = (await response.json()) as {
      reply?: unknown;
      actions?: unknown;
      error?: unknown;
    };
  } catch {
    data = null;
  }

  if (!response.ok) {
    const serverMessage =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `No se pudo procesar la orden (error ${response.status}).`;
    throw new Error(serverMessage);
  }

  const reply =
    data && typeof data.reply === 'string' && data.reply.trim()
      ? data.reply.trim()
      : 'Listo.';
  const actions =
    data && Array.isArray(data.actions)
      ? (data.actions as AssistantAction[])
      : [];

  return { reply, actions };
}
