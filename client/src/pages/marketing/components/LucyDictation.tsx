import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Mic, Square } from 'lucide-react';
import { cn } from '@/lib/utils';

type Language = 'tr-TR' | 'en-US';
type Phase = 'starting' | 'listening' | 'stopping';

// Safari and some Chromium releases still expose only the prefixed constructor.
interface BrowserRecognition {
  lang: Language;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
  }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => BrowserRecognition;

function recognitionConstructor(): RecognitionConstructor | undefined {
  const browser = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

function speechError(code: string): string {
  switch (code) {
    case 'not-allowed': return 'Allow microphone access in your browser to use dictation.';
    case 'audio-capture': return 'No microphone is available. Check your microphone settings.';
    case 'no-speech': return 'No speech was detected. Try again when you’re ready.';
    case 'network':
    case 'service-not-allowed': return 'The browser’s speech service is unavailable. Try again or type your message.';
    case 'language-not-supported': return 'Your browser could not recognize this language. Choose another language or type.';
    case 'aborted': return '';
    default: return 'Dictation stopped. Try again or type your message.';
  }
}

export function appendDictation(text: string, transcript: string): string {
  return text + (text && !/\s$/.test(text) ? ' ' : '') + transcript;
}

export function useLucyDictation(disabled: boolean, onTranscript: (text: string) => void) {
  const [language, setLanguage] = useState<Language>('tr-TR');
  const [phase, setPhase] = useState<Phase | null>(null);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const session = useRef<BrowserRecognition | null>(null);
  const supported = typeof window !== 'undefined' && Boolean(recognitionConstructor());

  const abort = useCallback(() => {
    const recognition = session.current;
    session.current = null;
    // A browser can dispatch delayed result and end events after aborting.
    try { recognition?.abort(); } catch { /* The browser already ended the session. */ }
  }, []);

  const cancel = useCallback(() => {
    abort();
    setPhase(null);
    setInterim('');
    setError('');
  }, [abort]);

  useEffect(() => abort, [abort]);
  useEffect(() => {
    if (disabled && session.current) cancel();
  }, [cancel, disabled]);

  function toggle() {
    if (disabled) return;
    const current = session.current;
    if (current) {
      if (phase === 'starting') {
        cancel();
      } else if (phase === 'listening') {
        setPhase('stopping');
        try { current.stop(); } catch { cancel(); }
      }
      return;
    }

    const Recognition = recognitionConstructor();
    if (!Recognition) return;
    setError('');
    try {
      const recognition = new Recognition();
      session.current = recognition;
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onstart = () => {
        if (session.current === recognition) setPhase('listening');
      };
      recognition.onresult = ({ resultIndex, results }) => {
        if (session.current !== recognition) return;
        const final: string[] = [];
        const partial: string[] = [];
        Array.from(results).forEach((result, index) => {
          const text = result[0]?.transcript.trim();
          if (!text) return;
          if (!result.isFinal) partial.push(text);
          else if (index >= resultIndex) final.push(text);
        });
        if (final.length) onTranscript(final.join(' '));
        setInterim(partial.join(' '));
      };
      recognition.onend = () => {
        if (session.current !== recognition) return;
        session.current = null;
        setPhase(null);
        setInterim('');
      };
      recognition.onerror = (event) => {
        if (session.current !== recognition) return;
        cancel();
        setError(speechError(event.error));
      };
      setPhase('starting');
      recognition.start();
    } catch (cause) {
      cancel();
      setError(speechError(cause instanceof DOMException && cause.name === 'NotAllowedError' ? 'not-allowed' : 'unknown'));
    }
  }

  return { supported, disabled, language, setLanguage, phase, interim, error, cancel, toggle };
}

export function LucyDictationControls({ dictation, light = false }: {
  dictation: ReturnType<typeof useLucyDictation>;
  light?: boolean;
}): JSX.Element | null {
  const { supported, disabled, language, setLanguage, phase, interim, error, toggle } = dictation;
  if (!supported) return null;

  const label = phase ? 'Stop dictation' : 'Start dictation';
  const status = phase === 'starting' ? 'Waiting for microphone…'
    : phase === 'stopping' ? 'Finishing dictation…' : 'Listening…';
  const buttonClass = light ? 'border-[#e8dcea] bg-white text-[#573868] hover:bg-[#f3ebf5]'
    : 'border-app-inputBorder bg-app-inputBg text-app-text hover:bg-app-nav-hover';
  return (
    <>
      <div className="flex shrink-0 items-center gap-1">
        <div className={cn('relative', light ? 'text-[#573868]' : 'text-app-text')}>
          <select aria-label="Dictation language" value={language} disabled={disabled || phase !== null}
            onChange={(event) => setLanguage(event.target.value === 'en-US' ? 'en-US' : 'tr-TR')}
            className={cn('h-11 w-14 appearance-none rounded-lg border pl-2 text-xs font-medium disabled:opacity-50', buttonClass)}>
            <option value="tr-TR" aria-label="Türkçe">TR</option>
            <option value="en-US" aria-label="English">EN</option>
          </select>
          <ChevronDown size={12} aria-hidden="true" className="pointer-events-none absolute right-2 top-4" />
        </div>
        <button type="button" aria-label={label} title={label} onClick={toggle} disabled={disabled || phase === 'stopping'}
          className={cn('grid size-11 place-items-center rounded-lg border disabled:opacity-50', buttonClass,
            phase && (light ? 'border-[#f0ccd2] bg-[#fff0f2] text-[#a32236]' : 'border-red-400/40 bg-red-500/15 text-red-300'))}>
          {phase ? <Square size={15} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
        </button>
      </div>
      {phase || error ? (
        <p className={cn('order-last w-full break-words text-xs', light ? 'text-[#665c68]' : 'text-app-muted',
          error && (light ? 'text-[#a32236]' : 'text-red-300'))}>
          <span role={error ? 'alert' : 'status'}>{error || status}</span>
          {interim ? <span aria-hidden="true"> {interim}</span> : null}
        </p>
      ) : null}
    </>
  );
}
