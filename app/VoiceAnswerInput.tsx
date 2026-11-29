"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RecognitionAlternativeLike = { transcript: string };
type RecognitionResultLike = {
  isFinal: boolean;
  [index: number]: RecognitionAlternativeLike;
};
type RecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<RecognitionResultLike>;
};
type RecognitionErrorEventLike = { error: string };

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type WindowWithSpeechRecognition = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

type VoiceAnswerInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void | Promise<void>;
  disabled?: boolean;
  language?: string;
};

const STOP_FALLBACK_MS = 3500;

function speechErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access was blocked. Allow access in your browser settings, or type your answer instead.";
    case "audio-capture":
      return "No microphone was found. Check your device, or type your answer instead.";
    case "no-speech":
      return "I didn't hear anything. Try recording again, or type your answer.";
    case "network":
      return "Speech recognition encountered a network error. You can still type your answer.";
    default:
      return "Voice input stopped unexpectedly. Try again, or type your answer instead.";
  }
}

/** Optional candidate-side speech-to-text. It never submits automatically. */
export default function VoiceAnswerInput({
  value,
  onChange,
  onSubmit,
  disabled = false,
  language = "en-IN",
}: VoiceAnswerInputProps) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const latestValueRef = useRef(value);
  const stoppingRef = useRef(false);
  const stopFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceError, setVoiceError] = useState("");

  useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  const clearStopFallback = useCallback(() => {
    if (stopFallbackRef.current) {
      clearTimeout(stopFallbackRef.current);
      stopFallbackRef.current = null;
    }
  }, []);

  const finishSession = useCallback((recognition: SpeechRecognitionLike) => {
    clearStopFallback();
    if (recognitionRef.current === recognition) recognitionRef.current = null;
    stoppingRef.current = false;
    setListening(false);
    setStopping(false);
    setInterimTranscript("");
  }, [clearStopFallback]);

  useEffect(() => {
    const speechWindow = window as WindowWithSpeechRecognition;
    setSupported(Boolean(speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition));

    return () => {
      clearStopFallback();
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        recognition.onstart = null;
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        try {
          recognition.abort();
        } catch {
          // The browser may already have closed the session.
        }
      }
    };
  }, [clearStopFallback]);

  const stopRecording = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      setListening(false);
      setStopping(false);
      stoppingRef.current = false;
      setInterimTranscript("");
      return;
    }

    // Update the UI immediately; do not wait for the browser's onend event.
    stoppingRef.current = true;
    setListening(false);
    setStopping(true);
    setInterimTranscript("");

    try {
      recognition.stop();
    } catch {
      // If stop() is rejected (for example, during startup), abort the session.
      try {
        recognition.abort();
      } catch {
        // The session may already be closed.
      }
      finishSession(recognition);
      return;
    }

    // Most browsers fire onend after stop(). This fallback prevents a stuck
    // "Finishing" state if a browser implementation fails to emit that event.
    clearStopFallback();
    stopFallbackRef.current = setTimeout(() => {
      if (recognitionRef.current !== recognition) return;
      try {
        recognition.abort();
      } catch {
        // Ignore a session that has already ended.
      }
      finishSession(recognition);
    }, STOP_FALLBACK_MS);
  }, [clearStopFallback, finishSession]);

  const startRecording = useCallback(() => {
    if (disabled || listening || stopping || recognitionRef.current) return;

    const speechWindow = window as WindowWithSpeechRecognition;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceError("Voice input isn't supported in this browser. You can type your answer instead.");
      return;
    }

    setVoiceError("");
    setInterimTranscript("");
    stoppingRef.current = false;

    const recognition = new Recognition();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      if (!stoppingRef.current) setListening(true);
    };

    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) finalText += transcript;
        else interimText += transcript;
      }

      if (finalText.trim()) {
        const currentText = latestValueRef.current;
        const separator = currentText.trim() ? " " : "";
        const nextText = `${currentText}${separator}${finalText.trim()}`;
        latestValueRef.current = nextText;
        onChange(nextText);
      }
      setInterimTranscript(interimText.trim());
    };

    recognition.onerror = (event) => {
      // `aborted` is expected when the fallback forcibly closes a session.
      if (event.error !== "aborted") setVoiceError(speechErrorMessage(event.error));
      finishSession(recognition);
    };

    recognition.onend = () => finishSession(recognition);

    recognitionRef.current = recognition;
    try {
      recognition.start();
      // Set this immediately so the user can stop even while the browser is
      // still initializing the microphone and recognition service.
      setListening(true);
    } catch {
      finishSession(recognition);
      setVoiceError("The microphone couldn't be started. Check browser permissions and try again.");
    }
  }, [disabled, finishSession, language, listening, onChange, stopping]);

  const submit = useCallback(() => {
    if (disabled || listening || stopping || value.trim().length < 12) return;
    void onSubmit();
  }, [disabled, listening, onSubmit, stopping, value]);

  const recordingActive = listening || stopping;

  return (
    <>
      <textarea
        id="answer"
        className="text-input answer-input"
        placeholder="Explain what you did, how it worked, and why you made those decisions…"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          latestValueRef.current = event.target.value;
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
      />

      {recordingActive && (
        <p role="status" aria-live="polite" style={{ margin: "8px 0 0", color: "#8b72d9", fontSize: "0.86rem" }}>
          <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, marginRight: 8, borderRadius: "50%", background: "#8b72d9" }} />
          {stopping
            ? "Finishing transcription…"
            : `Listening… ${interimTranscript ? `“${interimTranscript}”` : "Speak naturally."}`}
        </p>
      )}

      {voiceError && (
        <p role="alert" style={{ margin: "8px 0 0", color: "#a66b21", fontSize: "0.84rem" }}>
          {voiceError}
        </p>
      )}

      <div className="answer-actions">
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          {recordingActive ? (
            <button
              type="button"
              className="quiet-button"
              onClick={stopRecording}
              disabled={disabled || stopping}
              aria-pressed={!stopping}
            >
              <span aria-hidden="true">■</span> {stopping ? "Finishing transcription…" : "Stop recording"}
            </button>
          ) : (
            <button
              type="button"
              className="quiet-button"
              onClick={startRecording}
              disabled={disabled || !supported}
              title={supported ? "Start voice input" : "Voice input is not supported in this browser"}
              aria-pressed="false"
            >
              <span aria-hidden="true">🎙</span> {supported ? "Use microphone" : "Voice input unavailable"}
            </button>
          )}
          <span>Ctrl + Enter to submit · Review the transcript before sending</span>
        </div>
        <button
          type="button"
          className="primary-button"
          onClick={submit}
          disabled={disabled || recordingActive || value.trim().length < 12}
        >
          {disabled ? <><span className="spinner" /> Reviewing</> : <>Submit answer <span>→</span></>}
        </button>
      </div>
      <p style={{ margin: "8px 0 0", color: "var(--muted, #777)", fontSize: "0.76rem", lineHeight: 1.5 }}>
        Voice input depends on browser support and microphone permission. You can edit the transcript or type your answer instead.
      </p>
    </>
  );
}
