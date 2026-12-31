import type { LyricsRecord } from './lyrics';

export type TargetTranslationLang = 'es' | 'en' | 'pt' | 'fr' | 'it' | 'de';

export interface TranslationLanguageOption {
  code: TargetTranslationLang;
  label: string;
}

export const TRANSLATION_LANGUAGES: TranslationLanguageOption[] = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'Inglés' },
  { code: 'pt', label: 'Portugués' },
  { code: 'fr', label: 'Francés' },
  { code: 'it', label: 'Italiano' },
  { code: 'de', label: 'Alemán' },
];

export interface TranslatedLyricsData {
  targetLang: TargetTranslationLang;
  syncedLines: string[];
  plainLines: string[];
  engine: 'browser' | 'web';
  translatedAt: number;
}

const TOKEN_SEPARATOR = '\n<<<SNT_SEP>>>\n';

interface BrowserTranslatorInstance {
  translate: (text: string) => Promise<string>;
  destroy?: () => void;
}

interface BrowserTranslatorFactory {
  availability?: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<string>;
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<BrowserTranslatorInstance>;
}

interface BrowserLanguageDetectorInstance {
  detect: (
    text: string
  ) => Promise<Array<{ detectedLanguage?: string; confidence?: number }>>;
  destroy?: () => void;
}

interface BrowserLanguageDetectorFactory {
  availability?: () => Promise<string>;
  create: () => Promise<BrowserLanguageDetectorInstance>;
}

function getHeuristicSourceLanguage(
  sampleText: string,
  targetLang: TargetTranslationLang
): string {
  const lower = sampleText.toLowerCase();

  // Script-based detection
  if (/[\u3040-\u30ff\u31f0-\u31ff]/.test(sampleText)) return 'ja';
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(sampleText)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(sampleText)) return 'zh';
  if (/[\u0400-\u04ff]/.test(sampleText)) return 'ru';

  // Common Romance/Germanic markers
  const scores: Record<string, number> = {
    en: (lower.match(/\b(the|and|you|that|with|have|this|from|your|my|love|night|don't|i'm|it's|we|all)\b/g) || []).length,
    es: (lower.match(/\b(que|los|las|una|por|para|con|como|pero|más|todo|mi|tu|amor|noche|sin|yo)\b|[áéíóúñ¿¡]/g) || []).length,
    pt: (lower.match(/\b(não|você|para|com|como|mais|tudo|meu|sua|amor|noite|sem|eu)\b|[ãõç]/g) || []).length,
    fr: (lower.match(/\b(les|des|une|pour|avec|dans|mais|plus|tout|mon|ton|amour|nuit|je|tu|nous)\b|[àâêèéëîïôùûç]/g) || []).length,
    it: (lower.match(/\b(che|non|una|per|con|come|più|tutto|mio|tuo|amore|notte|senza|io|noi)\b/g) || []).length,
    de: (lower.match(/\b(und|der|die|das|ich|nicht|mit|ein|eine|für|wie|liebe|nacht)\b|[äöüß]/g) || []).length,
  };

  let bestLang = targetLang === 'en' ? 'es' : 'en';
  let bestScore = -1;
  for (const [lang, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      bestLang = lang;
    }
  }
  return bestLang;
}

async function detectLanguageWithBrowser(
  sampleText: string,
  targetLang: TargetTranslationLang
): Promise<string> {
  try {
    const win = window as unknown as {
      LanguageDetector?: BrowserLanguageDetectorFactory;
      ai?: { languageDetector?: BrowserLanguageDetectorFactory };
    };
    const detectorFactory = win.LanguageDetector || win.ai?.languageDetector;
    if (detectorFactory && typeof detectorFactory.create === 'function') {
      const detector = await detectorFactory.create();
      try {
        const results = await detector.detect(sampleText.slice(0, 1200));
        const top = results?.[0]?.detectedLanguage;
        if (top && top !== 'und') {
          return top.split('-')[0].toLowerCase();
        }
      } finally {
        detector.destroy?.();
      }
    }
  } catch {
    // Fallback to heuristic
  }
  return getHeuristicSourceLanguage(sampleText, targetLang);
}

async function tryTranslateWithBrowserApi(
  uniqueLines: string[],
  targetLang: TargetTranslationLang,
  signal?: AbortSignal
): Promise<string[] | null> {
  if (typeof window === 'undefined') return null;

  const win = window as unknown as {
    Translator?: BrowserTranslatorFactory;
    translation?: BrowserTranslatorFactory;
  };
  const factory = win.Translator || win.translation;
  if (!factory || typeof factory.create !== 'function') {
    return null;
  }

  try {
    const sample = uniqueLines.slice(0, 12).join('\n');
    const sourceLang = await detectLanguageWithBrowser(sample, targetLang);
    if (!sourceLang || sourceLang === targetLang) {
      // Let web auto-detect decide when heuristic thinks it might already be target
      return null;
    }

    if (typeof factory.availability === 'function') {
      const avail = await factory.availability({
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
      });
      if (avail === 'unavailable' || avail === 'no') {
        return null;
      }
    }

    const translator = await factory.create({
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
    });

    try {
      const out: string[] = [];
      for (const line of uniqueLines) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const translated = await translator.translate(line);
        out.push(translated.trim() || line);
      }
      return out;
    } finally {
      translator.destroy?.();
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    return null;
  }
}

async function translateChunkWithGoogleGtx(
  lines: string[],
  targetLang: TargetTranslationLang,
  signal?: AbortSignal
): Promise<string[] | null> {
  if (lines.length === 0) return [];
  const joined = lines.join(TOKEN_SEPARATOR);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(joined)}`;

  const res = await fetch(url, { method: 'GET', signal });
  if (!res.ok) return null;

  const data = (await res.json()) as unknown[];
  const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : null;
  if (!segments) return null;

  const fullText = segments
    .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
    .join('');

  const split = fullText.split(/\n?<<<\s*SNT_SEP\s*>>>\n?/);
  if (split.length === lines.length) {
    return split.map((item, i) => item.trim() || lines[i]);
  }

  // If separator was altered slightly by translation, fallback to per-line requests inside chunk
  const individual: string[] = [];
  for (const line of lines) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const singleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(line)}`;
    const singleRes = await fetch(singleUrl, { method: 'GET', signal });
    if (!singleRes.ok) return null;
    const singleData = (await singleRes.json()) as unknown[];
    const singleSegs = Array.isArray(singleData?.[0])
      ? (singleData[0] as unknown[][])
      : null;
    const text = singleSegs
      ? singleSegs
          .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim()
      : '';
    individual.push(text || line);
  }
  return individual;
}

async function translateLineWithMyMemory(
  line: string,
  sourceLang: string,
  targetLang: TargetTranslationLang,
  signal?: AbortSignal
): Promise<string | null> {
  const src = sourceLang === targetLang ? 'en' : sourceLang;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    line
  )}&langpair=${encodeURIComponent(`${src}|${targetLang}`)}`;
  const res = await fetch(url, { method: 'GET', signal });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    responseStatus?: number;
    responseData?: { translatedText?: string };
  };
  if (data.responseStatus !== 200) return null;
  const translated = data.responseData?.translatedText?.trim();
  return translated || null;
}

async function translateUniqueLinesWeb(
  uniqueLines: string[],
  targetLang: TargetTranslationLang,
  signal?: AbortSignal
): Promise<string[]> {
  // Batch into <= 900-char chunks to keep URL lengths safe on mobile & desktop
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const line of uniqueLines) {
    const addition = line.length + TOKEN_SEPARATOR.length;
    if (current.length > 0 && (currentLen + addition > 850 || current.length >= 14)) {
      chunks.push(current);
      current = [];
      currentLen = 0;
    }
    current.push(line);
    currentLen += addition;
  }
  if (current.length > 0) chunks.push(current);

  const results: string[] = [];
  const sampleText = uniqueLines.slice(0, 12).join('\n');
  const heuristicSrc = getHeuristicSourceLanguage(sampleText, targetLang);

  for (const chunk of chunks) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      const gtxResult = await translateChunkWithGoogleGtx(
        chunk,
        targetLang,
        signal
      );
      if (gtxResult && gtxResult.length === chunk.length) {
        results.push(...gtxResult);
        continue;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }

    // Fallback to MyMemory line-by-line for this chunk
    for (const line of chunk) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const mm = await translateLineWithMyMemory(
          line,
          heuristicSrc,
          targetLang,
          signal
        );
        results.push(mm || line);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        results.push(line);
      }
    }
  }

  return results;
}

export async function translateLyricsRecord(params: {
  record: LyricsRecord;
  targetLang: TargetTranslationLang;
  signal?: AbortSignal;
}): Promise<TranslatedLyricsData> {
  const { record, targetLang, signal } = params;

  const syncedInput = record.hasSynced
    ? record.syncedLyrics.map((l) => l.text)
    : [];
  const plainInput = record.plainLyrics
    ? record.plainLyrics.split(/\r?\n/)
    : syncedInput;

  const sourceLines = syncedInput.length > 0 ? syncedInput : plainInput;
  const uniqueNonEmpty: string[] = [];
  const seen = new Set<string>();

  for (const raw of sourceLines) {
    const clean = raw.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    uniqueNonEmpty.push(clean);
  }

  if (uniqueNonEmpty.length === 0) {
    return {
      targetLang,
      syncedLines: syncedInput,
      plainLines: plainInput,
      engine: 'browser',
      translatedAt: Date.now(),
    };
  }

  let engine: 'browser' | 'web' = 'browser';
  let translatedUnique = await tryTranslateWithBrowserApi(
    uniqueNonEmpty,
    targetLang,
    signal
  );

  if (!translatedUnique) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error(
        'Sin conexión a internet y tu navegador no tiene traductor local disponible para este idioma.'
      );
    }
    engine = 'web';
    translatedUnique = await translateUniqueLinesWeb(
      uniqueNonEmpty,
      targetLang,
      signal
    );
  }

  const dict = new Map<string, string>();
  uniqueNonEmpty.forEach((orig, idx) => {
    dict.set(orig, translatedUnique?.[idx] || orig);
  });

  const mapLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    return dict.get(trimmed) || line;
  };

  return {
    targetLang,
    syncedLines: syncedInput.map(mapLine),
    plainLines: plainInput.map(mapLine),
    engine,
    translatedAt: Date.now(),
  };
}
