import { useEffect, useRef, useState } from "react";
import type { Role } from "../session";
import { Icon } from "../ui";
import {
  GREETING_REPLY,
  HELP_REPLY,
  LANGS,
  LANG_LABEL,
  PATIENT_INTENTS,
  STAFF_INTENTS,
  UNKNOWN_REPLY,
  VOICE_REPLIES,
  localized,
  understand,
} from "./intents";
import type { Intent, Lang } from "./intents";
import { listen, voiceSupported } from "./speech";
import type { VoiceSession } from "./speech";

interface Message {
  id: number;
  from: "bot" | "user";
  text: string;
}

/**
 * Floating navigation assistant. Every answer comes from the local keyword
 * table in intents.ts and ends in a hash navigation — no network, no model.
 *
 * Voice search uses the browser's recogniser only to turn speech into text in
 * the chosen regional language; the text then takes the same offline route as
 * typing, so what is understood is identical either way.
 */
export function Assistant({
  role,
  base,
  allowed,
}: {
  role: Role;
  base: string;
  allowed: string[];
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [voiceLang, setVoiceLang] = useState<Lang>("en");
  const [listening, setListening] = useState(false);
  const [voiceOk] = useState(voiceSupported);
  const [messages, setMessages] = useState<Message[]>([]);
  const nextId = useRef(1);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  const session = useRef<VoiceSession | null>(null);

  const intents: Intent[] = (role === "patient" ? PATIENT_INTENTS : STAFF_INTENTS).filter(
    (intent) => allowed.includes(intent.key),
  );

  const suggestions = role === "patient"
    ? ["Book an appointment", "My bills", "My medical records"]
    : ["Appointments", "Patients", "Pharmacy", "Billing"];

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((id) => window.clearTimeout(id));
      session.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    if (messages.length === 0) {
      setMessages([{ id: nextId.current++, from: "bot", text: GREETING_REPLY.en }]);
    }
    inputRef.current?.focus();
  }, [open, messages.length]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  function later(fn: () => void, ms: number) {
    timers.current.push(window.setTimeout(fn, ms));
  }

  function stopVoice() {
    session.current?.stop();
    session.current = null;
    setListening(false);
  }

  function say(text: string) {
    setMessages((list) => [...list, { id: nextId.current++, from: "bot", text }]);
  }

  function send(raw: string) {
    const text = raw.trim();
    if (!text) return;
    setMessages((list) => [...list, { id: nextId.current++, from: "user", text }]);
    setInput("");
    setThinking(true);

    const result = understand(text, intents);

    later(() => {
      setThinking(false);
      setLang(result.lang);

      let reply: string;
      let target: Intent | null = null;

      if (result.kind === "intent" && result.intent) {
        reply = localized(result.intent.reply, result.lang);
        target = result.intent;
      } else if (result.kind === "help") {
        reply = localized(HELP_REPLY, result.lang);
      } else if (result.kind === "greeting") {
        reply = localized(GREETING_REPLY, result.lang);
      } else {
        reply = localized(UNKNOWN_REPLY, result.lang);
      }

      say(reply);

      if (target) {
        const route = `${base}/${target.key}`;
        later(() => {
          window.location.hash = route;
          setOpen(false);
        }, 850);
      }
    }, 280);
  }

  function startVoice() {
    if (listening) {
      stopVoice();
      return;
    }
    const started = listen(voiceLang, {
      onInterim: (text) => setInput(text),
      onFinal: (text) => {
        session.current = null;
        setListening(false);
        setInput("");
        if (text) send(text);
        else say(localized(VOICE_REPLIES.nospeech, voiceLang));
      },
      onError: (failure) => {
        session.current = null;
        setListening(false);
        setInput("");
        say(localized(VOICE_REPLIES[failure], voiceLang));
      },
    });
    if (started) {
      session.current = started;
      setListening(true);
    }
  }

  return (
    <div className={`assistant ${role === "patient" ? "above-tabs" : ""}`}>
      {open && (
        <div
          className="assistant-panel"
          role="dialog"
          aria-label="Sapthagiri navigation assistant"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              stopVoice();
              setOpen(false);
            }
          }}
        >
          <header className="assistant-head">
            <div className="assistant-head-mark" aria-hidden="true">✚</div>
            <div className="assistant-head-text">
              <strong>Sapthagiri assistant</strong>
              <span>Guides you inside the app · works offline</span>
            </div>
            <button
              className="assistant-close"
              onClick={() => {
                stopVoice();
                setOpen(false);
              }}
              aria-label="Close assistant"
            >
              ×
            </button>
          </header>

          <div className="assistant-log" ref={logRef}>
            {messages.map((message) => (
              <div key={message.id} className={`assistant-msg ${message.from}`}>
                {message.text}
              </div>
            ))}
            {thinking && (
              <div className="assistant-msg bot typing" aria-label="Thinking">
                <span />
                <span />
                <span />
              </div>
            )}
          </div>

          <div className="assistant-chips">
            {suggestions.map((suggestion) => (
              <button key={suggestion} onClick={() => send(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>

          {voiceOk && (
            <div className="assistant-langs" role="group" aria-label="Language for speaking">
              <span>Speak</span>
              {LANGS.map((code) => (
                <button
                  key={code}
                  type="button"
                  className={code === voiceLang ? "active" : ""}
                  aria-pressed={code === voiceLang}
                  onClick={() => {
                    setVoiceLang(code);
                    setLang(code);
                    if (listening) stopVoice();
                  }}
                >
                  {LANG_LABEL[code]}
                </button>
              ))}
            </div>
          )}

          <form
            className="assistant-form"
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
          >
            {voiceOk && (
              <button
                type="button"
                className={`assistant-mic ${listening ? "listening" : ""}`}
                onClick={startVoice}
                aria-pressed={listening}
                aria-label={
                  listening ? "Stop listening" : `Speak your question in ${LANG_LABEL[voiceLang]}`
                }
                title={listening ? "Stop listening" : "Speak instead of typing"}
              >
                <Icon name="mic" size={17} />
              </button>
            )}
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={
                listening ? "Listening… speak now" : "Book an appointment / बिल / ಬಿಲ್"
              }
              aria-label="Ask where to go"
            />
            <button type="submit" className="assistant-send" aria-label="Send">
              <Icon name="plus" size={16} />
            </button>
          </form>

          <p className="assistant-foot">
            {lang === "en"
              ? "English · ಕನ್ನಡ · हिन्दी · తెలుగు · தமிழ்"
              : `Replying in ${LANG_LABEL[lang]}`}
            {voiceOk ? " · tap the mic to speak" : " · voice search needs Chrome or Edge"}
          </p>
        </div>
      )}

      <button
        className="assistant-fab"
        onClick={() => {
          if (open) stopVoice();
          setOpen(!open);
        }}
        aria-expanded={open}
        aria-label="Open navigation assistant"
      >
        <Icon name={open ? "plus" : "sparkle"} size={19} />
        <span>{open ? "Close" : "Ask"}</span>
      </button>
    </div>
  );
}