/**
 * Voice search for the navigation assistant.
 *
 * Uses the browser's own speech recogniser (Web Speech API): the transcript is
 * handed back as text and matched by the same offline keyword table as typing,
 * so this adds no network call of its own and no model. Each assistant language
 * maps to its BCP-47 tag, which is what lets kn-IN / hi-IN / te-IN / ta-IN
 * speech be recognised at all.
 */
import type { Lang } from "./intents";

const LANG_TAG: Record<Lang, string> = {
  en: "en-IN",
  kn: "kn-IN",
  hi: "hi-IN",
  te: "te-IN",
  ta: "ta-IN",
};

type RecognizedResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };

interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognizedResult>;
}

interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognizerCtor = new () => Recognizer;

/** SpeechRecognition is still prefixed in Chrome/Edge; Firefox/Safari lack it. */
function recognizerCtor(): RecognizerCtor | null {
  const scope = window as unknown as {
    SpeechRecognition?: RecognizerCtor;
    webkitSpeechRecognition?: RecognizerCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function voiceSupported(): boolean {
  return recognizerCtor() !== null;
}

export type VoiceFailure = "unsupported" | "blocked" | "nospeech" | "error";

export interface VoiceSession {
  stop(): void;
}

export interface VoiceHandlers {
  /** Live partial words, shown in the input while the user is talking. */
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (failure: VoiceFailure) => void;
}

/**
 * Starts one listening turn in `lang`. Returns a handle used to stop early, or
 * null when the platform refused to start (the reason goes to onError).
 */
export function listen(lang: Lang, handlers: VoiceHandlers): VoiceSession | null {
  const Recognizer = recognizerCtor();
  if (!Recognizer) {
    handlers.onError("unsupported");
    return null;
  }

  const recognizer = new Recognizer();
  recognizer.lang = LANG_TAG[lang];
  recognizer.continuous = false;
  recognizer.interimResults = true;
  recognizer.maxAlternatives = 1;

  let heard = false;
  let settled = false;

  function settle(failure?: VoiceFailure) {
    if (settled) return;
    settled = true;
    if (failure) handlers.onError(failure);
    else if (!heard) handlers.onError("nospeech");
  }

  recognizer.onresult = (event) => {
    let interim = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const transcript = result[0]?.transcript ?? "";
      if (result.isFinal) {
        heard = true;
        handlers.onFinal(transcript.trim());
      } else {
        interim += transcript;
      }
    }
    if (interim) handlers.onInterim(interim);
  };

  recognizer.onerror = (event) => {
    if (heard) return;
    const reason = event.error;
    settle(
      reason === "not-allowed" || reason === "service-not-allowed"
        ? "blocked"
        : reason === "no-speech"
          ? "nospeech"
          : "error",
    );
  };

  recognizer.onend = () => settle();

  try {
    recognizer.start();
  } catch {
    handlers.onError("error");
    return null;
  }

  return {
    stop() {
      try {
        recognizer.stop();
      } catch {
        /* already closed */
      }
    },
  };
}
