import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Send, Sparkles, WifiOff } from 'lucide-react';
import {
  AssistantAction,
  describeAssistantAction,
  sendSonataAssistantCommand,
} from '../lib/geminiAssistant';
import { YouTubePlaylist } from '../lib/youtube';
import { PlayableTrack } from './YouTubePlayerBar';

interface GeminiAssistantWidgetProps {
  playlists: YouTubePlaylist[];
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  activeTab?: string;
  onExecuteAction: (action: AssistantAction) => void;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

const EXAMPLE_COMMANDS = [
  'Modo juegos y EQ pasos',
  'Pon tema Lore Engine',
  'Apaga en 20 min',
  'Abre el estudio',
];

export const GeminiAssistantWidget: React.FC<GeminiAssistantWidgetProps> = ({
  playlists,
  currentTrack,
  isPlaying,
  activeTab,
  onExecuteAction,
  onNotify,
}) => {
  const [command, setCommand] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [lastActions, setLastActions] = useState<string[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      abortRef.current?.abort();
    };
  }, []);

  const playlistMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const pl of playlists) {
      map.set(pl.id, pl.title);
    }
    return map;
  }, [playlists]);

  const submitCommand = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isLoading) return;
    if (!isOnline) {
      setErrorText('Necesitas conexión a internet para usar Gemini.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setErrorText(null);

    try {
      const result = await sendSonataAssistantCommand(
        text,
        {
          playlists: playlists.slice(0, 40).map((p) => ({
            id: p.id,
            title: p.title,
          })),
          currentTrackTitle: currentTrack?.title,
          currentTrackArtist: currentTrack?.artist,
          activeTab: activeTab || 'home',
          isPlaying,
        },
        controller.signal
      );

      for (const action of result.actions) {
        onExecuteAction(action);
      }

      setLastReply(result.reply);
      setLastActions(
        result.actions.map((a) => describeAssistantAction(a, playlistMap))
      );
      setCommand('');
      if (result.actions.length > 0) {
        onNotify('info', result.reply);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo procesar tu orden con Gemini.';
      setErrorText(msg);
      onNotify('error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCommand(command);
  };

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-[#FF5263] shrink-0" />
          <h3 className="text-xs font-semibold text-white truncate">
            Asistente Gemini
          </h3>
        </div>
        <span className="text-[11px] text-[#8E8E9B] whitespace-nowrap shrink-0">
          {isOnline ? 'Solo con internet' : 'Sin conexión'}
        </span>
      </div>

      {!isOnline ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 flex items-start gap-2.5">
          <WifiOff className="h-4 w-4 text-[#8E8E9B] shrink-0 mt-0.5" />
          <p className="text-xs text-[#9898A6] leading-relaxed">
            Este widget funciona únicamente en línea con Gemini. Reconéctate a
            internet para dar órdenes a Sonata.
          </p>
        </div>
      ) : (
        <p className="text-[11.5px] text-[#8E8E9B] leading-relaxed">
          Escribe una orden en español para controlar música, playlists, modos,
          ecualizador, temporizador o paleta visual.
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex gap-1.5">
        <input
          type="text"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          disabled={!isOnline || isLoading}
          maxLength={400}
          placeholder="Ej. Mezcla mi lista de rock y pon EQ bajo…"
          aria-label="Orden para el asistente Gemini"
          className="flex-1 min-w-0 rounded-lg bg-[#09090B] border border-white/[0.09] px-2.5 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E]/60 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!isOnline || isLoading || !command.trim()}
          aria-label="Enviar orden a Gemini"
          className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] disabled:opacity-45 text-white text-xs font-semibold transition-colors shrink-0"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {EXAMPLE_COMMANDS.map((sample) => (
          <button
            key={sample}
            type="button"
            disabled={!isOnline || isLoading}
            onClick={() => void submitCommand(sample)}
            className="px-2 py-1 rounded-lg border border-white/[0.08] bg-[#09090B] hover:border-white/25 text-[11px] text-[#B3B3BE] hover:text-white transition-colors disabled:opacity-45"
          >
            {sample}
          </button>
        ))}
      </div>

      {errorText && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2 text-[11.5px] text-red-200 leading-relaxed">
          {errorText}
        </div>
      )}

      {lastReply && !errorText && (
        <div className="rounded-xl bg-[#09090B] border border-white/[0.07] px-3 py-2.5 space-y-1">
          <p className="text-xs text-[#E4E4EC] leading-relaxed">{lastReply}</p>
          {lastActions.length > 0 && (
            <p className="text-[11px] text-[#8E8E9B]">
              {lastActions.join(' · ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
