"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ask, transcribe } from "@/lib/api";
import { loadLetters } from "@/lib/letters";
import { getSettings } from "@/lib/settings";
import type { AskResponse } from "@/lib/types";

// The question and answer are shown as plain text only. Only sender, type, deadline
// and summary are sent to /api/ask.

type Phase = "idle" | "recording" | "transcribing" | "asking";

const statusText: Record<Phase, string> = {
  idle: "",
  recording: "Listening",
  transcribing: "Working out what you said…",
  asking: "Looking through your letters…",
};

export default function VoiceSearch({ view }: { view: "list" | "wall" }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AskResponse | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const stopRequested = useRef(false);

  async function start() {
    if (phase !== "idle") return;
    setError("");
    setQuestion("");
    setResult(null);
    if (!navigator.onLine) {
      setError("Voice search needs a signal. Your letters are still here below.");
      return;
    }
    stopRequested.current = false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("We couldn't use your microphone.");
      return;
    }

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => {
      // Always release the mic so its light goes off.
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      void search(new Blob(chunks, { type: recorder.mimeType }));
    };
    recorderRef.current = recorder;
    recorder.start();
    setPhase("recording");
    // The user let go before the microphone was ready.
    if (stopRequested.current) recorder.stop();
  }

  function stop() {
    stopRequested.current = true;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function search(audio: Blob) {
    try {
      setPhase("transcribing");
      const { text } = await transcribe(audio);
      setQuestion(text);

      setPhase("asking");
      const letters = (await loadLetters()).map(({ record }) => ({
        id: record.id,
        sender: record.sender,
        letterType: record.letterType,
        deadline: record.deadline,
        summary: record.summary,
      }));
      const res = await ask({ question: text, letters, language: getSettings().language });
      setResult(res);
      if (res.letterId && view === "wall") router.push(`/demo?highlight=${res.letterId}`);
    } catch (err) {
      console.error(err);
      setError("Sorry, something went wrong. Please try again.");
    } finally {
      setPhase("idle");
    }
  }

  function isTalkKey(event: React.KeyboardEvent) {
    return event.key === " " || event.key === "Enter";
  }

  return (
    <section aria-labelledby="ask-heading">
      <h2 id="ask-heading">Ask about your letters</h2>
      <button
        type="button"
        className="big talk"
        disabled={phase === "transcribing" || phase === "asking"}
        onPointerDown={() => void start()}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onKeyDown={(event) => {
          if (!isTalkKey(event)) return;
          event.preventDefault();
          if (!event.repeat) void start();
        }}
        onKeyUp={(event) => {
          if (!isTalkKey(event)) return;
          event.preventDefault();
          stop();
        }}
      >
        <span aria-hidden="true">🎤</span>
        {phase === "recording" ? "Listening… let go when you're done" : "Hold to talk"}
      </button>

      <p className="status" aria-live="polite">
        {statusText[phase]}
      </p>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {question && <p>You asked: {question}</p>}
      <div aria-live="polite">
        {result && (
          <p>
            {result.answer}{" "}
            {result.letterId && <Link href={`/letter?id=${result.letterId}`}>Open this letter</Link>}
          </p>
        )}
      </div>
    </section>
  );
}
