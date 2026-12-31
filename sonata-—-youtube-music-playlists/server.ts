import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type AllowedTab = 'home' | 'library' | 'local' | 'studio';
type AllowedMode = 'gaming' | 'drive' | 'zen';
type AllowedEqPreset =
  | 'flat'
  | 'steps'
  | 'epic'
  | 'voice'
  | 'bass'
  | 'vocal'
  | 'night';
type AllowedTheme = 'lore_engine' | 'oled' | 'light' | 'preset';

type AssistantActionType =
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

interface ValidatedAssistantAction {
  type: AssistantActionType;
  value?: string;
  minutes?: number;
}

interface IncomingPlaylistRef {
  id: string;
  title: string;
}

const VALID_TABS = new Set<AllowedTab>(['home', 'library', 'local', 'studio']);
const VALID_MODES = new Set<AllowedMode>(['gaming', 'drive', 'zen']);
const VALID_EQ_PRESETS = new Set<AllowedEqPreset>([
  'flat',
  'steps',
  'epic',
  'voice',
  'bass',
  'vocal',
  'night',
]);
const VALID_THEMES = new Set<AllowedTheme>([
  'lore_engine',
  'oled',
  'light',
  'preset',
]);
const SIMPLE_ACTIONS = new Set<AssistantActionType>([
  'play',
  'pause',
  'toggle_play',
  'next',
  'previous',
  'toggle_shuffle',
  'toggle_mute',
  'toggle_karaoke',
  'close_modes',
]);

const ASSISTANT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description:
        'Respuesta breve, cálida y clara en español (1 o 2 frases) explicando qué se hizo o si no se encontró la playlist.',
    },
    actions: {
      type: 'array',
      description:
        'Lista ordenada de acciones seguras para ejecutar en Sonata (máximo 5).',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [
              'play',
              'pause',
              'toggle_play',
              'next',
              'previous',
              'toggle_shuffle',
              'toggle_mute',
              'toggle_karaoke',
              'open_tab',
              'open_playlist',
              'shuffle_playlist',
              'open_mode',
              'close_modes',
              'set_eq',
              'set_theme',
              'set_sleep_timer',
            ],
          },
          value: {
            type: 'string',
            description:
              'Para open_tab: home|library|local|studio. Para open_playlist/shuffle_playlist: id exacto de una playlist disponible. Para open_mode: gaming|drive|zen. Para set_eq: flat|steps|epic|voice|bass|vocal|night. Para set_theme: lore_engine|oled|light|preset.',
          },
          minutes: {
            type: 'integer',
            description:
              'Solo para set_sleep_timer: minutos entre 1 y 180, o 0 para desactivar.',
          },
        },
        required: ['type'],
      },
    },
  },
  required: ['reply', 'actions'],
};

// Lightweight per-IP rate limiting (20 requests / minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 20) return false;
  bucket.count += 1;
  return true;
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function validateActions(
  rawActions: unknown,
  allowedPlaylistIds: Set<string>
): ValidatedAssistantAction[] {
  if (!Array.isArray(rawActions)) return [];
  const valid: ValidatedAssistantAction[] = [];

  for (const item of rawActions.slice(0, 5)) {
    if (!item || typeof item !== 'object') continue;
    const rawType = (item as { type?: unknown }).type;
    if (typeof rawType !== 'string') continue;

    if (SIMPLE_ACTIONS.has(rawType as AssistantActionType)) {
      valid.push({ type: rawType as AssistantActionType });
      continue;
    }

    const rawValue = cleanText((item as { value?: unknown }).value, 140);

    if (rawType === 'open_tab' && VALID_TABS.has(rawValue as AllowedTab)) {
      valid.push({ type: 'open_tab', value: rawValue });
      continue;
    }

    if (
      (rawType === 'open_playlist' || rawType === 'shuffle_playlist') &&
      rawValue &&
      allowedPlaylistIds.has(rawValue)
    ) {
      valid.push({ type: rawType, value: rawValue });
      continue;
    }

    if (rawType === 'open_mode' && VALID_MODES.has(rawValue as AllowedMode)) {
      valid.push({ type: 'open_mode', value: rawValue });
      continue;
    }

    if (rawType === 'set_eq' && VALID_EQ_PRESETS.has(rawValue as AllowedEqPreset)) {
      valid.push({ type: 'set_eq', value: rawValue });
      continue;
    }

    if (rawType === 'set_theme' && VALID_THEMES.has(rawValue as AllowedTheme)) {
      valid.push({ type: 'set_theme', value: rawValue });
      continue;
    }

    if (rawType === 'set_sleep_timer') {
      const rawMinutes = Number((item as { minutes?: unknown }).minutes);
      if (Number.isFinite(rawMinutes)) {
        const clamped = Math.round(rawMinutes);
        if (clamped >= 0 && clamped <= 180) {
          valid.push({ type: 'set_sleep_timer', minutes: clamped });
        }
      }
    }
  }

  return valid;
}

function getUpstreamStatus(err: unknown): number {
  if (!err || typeof err !== 'object') return 502;
  const e = err as { status?: number; code?: number };
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 600) {
    return e.status;
  }
  if (typeof e.code === 'number' && e.code >= 400 && e.code < 600) {
    return e.code;
  }
  return 502;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/sonata-assistant', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error:
          'Has enviado demasiadas órdenes seguidas. Espera unos segundos e intenta de nuevo.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'El asistente Gemini aún no está configurado en el servidor (añade GEMINI_API_KEY en Settings > Secrets).',
      });
      return;
    }

    const body = req.body as {
      command?: unknown;
      context?: {
        playlists?: unknown;
        currentTrackTitle?: unknown;
        currentTrackArtist?: unknown;
        activeTab?: unknown;
        isPlaying?: unknown;
      };
    };

    const command = cleanText(body?.command, 400);
    if (!command) {
      res.status(400).json({
        error: 'Escribe una orden para que Sonata pueda ayudarte.',
      });
      return;
    }

    const rawPlaylists = Array.isArray(body?.context?.playlists)
      ? body.context.playlists
      : [];
    const playlists: IncomingPlaylistRef[] = [];
    const allowedPlaylistIds = new Set<string>();
    for (const item of rawPlaylists.slice(0, 40)) {
      if (!item || typeof item !== 'object') continue;
      const id = cleanText((item as { id?: unknown }).id, 120);
      const title = cleanText((item as { title?: unknown }).title, 120);
      if (id && title && !allowedPlaylistIds.has(id)) {
        allowedPlaylistIds.add(id);
        playlists.push({ id, title });
      }
    }

    const currentTrackTitle = cleanText(body?.context?.currentTrackTitle, 140);
    const currentTrackArtist = cleanText(
      body?.context?.currentTrackArtist,
      120
    );
    const activeTab = cleanText(body?.context?.activeTab, 40) || 'home';
    const isPlaying = Boolean(body?.context?.isPlaying);

    const contextSummary = [
      `Pestaña actual: ${activeTab}`,
      `Reproduciendo ahora: ${isPlaying ? 'Sí' : 'No'}`,
      currentTrackTitle
        ? `Canción actual: "${currentTrackTitle}"${
            currentTrackArtist ? ` de ${currentTrackArtist}` : ''
          }`
        : 'Canción actual: ninguna',
      playlists.length > 0
        ? `Playlists disponibles (usa exactamente el id):\n${playlists
            .map((p) => `- id: "${p.id}" | título: "${p.title}"`)
            .join('\n')}`
        : 'Playlists disponibles: ninguna cargada ahora.',
    ].join('\n');

    const systemInstruction = `Eres el asistente integrado de Sonata, un reproductor de música y estudio de creación.
Tu trabajo es interpretar la orden del usuario en español y devolver únicamente acciones permitidas en JSON estricto.

Reglas estrictas:
- Responde siempre en español natural, breve y amable (máximo 2 frases).
- Nunca inventes IDs de playlists. Si el usuario pide abrir o mezclar una playlist que no está en la lista, responde amablemente que no la encontraste y devuelve "actions": [].
- Solo usa los valores válidos de:
  * open_tab: "home" (Inicio), "library" (Playlists), "local" (Música local offline), "studio" (Estudio e instrumentos).
  * open_mode: "gaming" (Modo Videojuegos), "drive" (Modo Auto/Escritorio), "zen" (Modo Zen).
  * close_modes: cerrar overlays/modos abiertos.
  * set_eq: "flat" (Plano), "steps" (Pasos/Detalles), "epic" (Ambiente Épico), "voice" (Voz/Discord), "bass" (Bass Boost), "vocal" (Voz clara), "night" (Noche).
  * set_theme: "lore_engine" (paleta Lore Engine), "oled" (Negro OLED), "light" (Papel Claro), "preset" (Tema estándar).
  * set_sleep_timer: minutes entre 1 y 180, o 0 para desactivar.
  * Acciones simples: "play", "pause", "toggle_play", "next", "previous", "toggle_shuffle", "toggle_mute", "toggle_karaoke".
- Si la orden combina varias acciones (ej. "modo juegos y EQ pasos"), devuélvelas en orden.
- Si la orden no corresponde a controles de la app o pide algo peligroso/borrar datos, explica qué sí puedes controlar y devuelve "actions": [].`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: `${contextSummary}\n\nOrden del usuario: ${command}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ASSISTANT_RESPONSE_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim() || '';
      if (!rawOutput) {
        res.status(502).json({
          error: 'Gemini devolvió una respuesta vacía. Intenta reformular tu orden.',
        });
        return;
      }

      let parsed: { reply?: unknown; actions?: unknown };
      try {
        parsed = JSON.parse(rawOutput) as {
          reply?: unknown;
          actions?: unknown;
        };
      } catch {
        res.status(502).json({
          error: 'No se pudo interpretar la respuesta de Gemini. Intenta de nuevo.',
        });
        return;
      }

      const actions = validateActions(parsed.actions, allowedPlaylistIds);
      const reply =
        cleanText(parsed.reply, 360) ||
        (actions.length > 0
          ? 'Listo, apliqué tu orden en Sonata.'
          : 'No encontré una acción directa para esa orden.');

      res.json({ reply, actions });
    } catch (err) {
      const status = getUpstreamStatus(err);
      console.error('[sonata-assistant] upstream error:', status, err);
      if (status === 400 || status === 401 || status === 403) {
        res.status(status).json({
          error:
            'No se pudo validar GEMINI_API_KEY en el servidor. Revisa tu clave en Settings > Secrets.',
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error:
            'Se alcanzó temporalmente el límite de Gemini. Espera un momento e intenta de nuevo.',
        });
        return;
      }
      res.status(502).json({
        error:
          'No se pudo conectar con Gemini en este momento. Verifica tu conexión a internet.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader(
              'Cache-Control',
              'no-cache, no-store, must-revalidate'
            );
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Ruta de API no encontrada.' });
        return;
      }
      if (fs.existsSync(indexPath)) {
        res.setHeader(
          'Cache-Control',
          'no-cache, no-store, must-revalidate'
        );
        res.sendFile(indexPath);
        return;
      }
      res.status(404).send('Build not found');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sonata server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sonata server:', err);
  process.exit(1);
});
