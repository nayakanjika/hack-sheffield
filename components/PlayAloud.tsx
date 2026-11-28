"use client";

import { useEffect, useRef, useState } from "react";
import { speak } from "@/lib/api";
import { getCachedAudio, saveCachedAudio } from "@/lib/audio";
import { speechLang } from "@/lib/format";

// In fake mode (NEXT_PUBLIC_FAKE_API=1) we skip /api/speak and use the browser's own
// speechSynthesis instead. That audio can't be captured, so nothing is cached in fake mode.
const FAKE = process.env.NEXT_PUBLIC_FAKE_API === "1";

type Status = "idle" | "loading" | "playing" | "paused" | "offline" | "error";

const statusText: Record<Status, string> = {
  idle: "",
  loading: "Getting the audio ready…",
  playing: "Playing",
  paused: "Paused",
  offline: "This letter hasn't been played before, so it can't be read aloud offline yet.",
  error: "Sorry, we couldn't play this letter. Please try again.",
};

interface PlayAloudProps {
  letterId: string;
  language: string;
  /** Exactly what will be read out; also shown on screen. */
  text: string;
}

export default function PlayAloud({ letterId, language, text }: PlayAloudProps) {
  const [status, setStatus] = useState<Status>("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  function releaseUrl() {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }

  // Stop everything and free the object URL when leaving the page.
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      if (FAKE && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, []);

  function playWithSpeechSynthesis() {
    if (typeof speechSynthesis === "undefined") {
      setStatus("error");
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLang(language);
    utterance.onend = () => setStatus("idle");
    utterance.onerror = (event) => {
      if (event.error !== "interrupted" && event.error !== "canceled") setStatus("error");
    };
    speechSynthesis.speak(utterance);
    setStatus("playing");
  }

  async function playWithAudio() {
    setStatus("loading");
    try {
      let blob = await getCachedAudio(letterId);
      if (!blob) {
        if (!navigator.onLine) {
          setStatus("offline");
          return;
        }
        blob = await speak(text, language);
        await saveCachedAudio(letterId, blob);
      }

      if (!audioRef.current) {
        const audio = new Audio();
        audio.onended = () => {
          setStatus("idle");
          releaseUrl();
        };
        audio.onerror = () => {
          setStatus("error");
          releaseUrl();
        };
        audioRef.current = audio;
      }

      releaseUrl();
      urlRef.current = URL.createObjectURL(blob);
      audioRef.current.src = urlRef.current;
      await audioRef.current.play();
      setStatus("playing");
    } catch (error) {
      console.error(error);
      releaseUrl();
      setStatus("error");
    }
  }

  function handleClick() {
    if (status === "playing") {
      if (FAKE) speechSynthesis.pause();
      else audioRef.current?.pause();
      setStatus("paused");
      return;
    }
    if (status === "paused") {
      if (FAKE) {
        speechSynthesis.resume();
        setStatus("playing");
      } else {
        audioRef.current
          ?.play()
          .then(() => setStatus("playing"))
          .catch(() => setStatus("error"));
      }
      return;
    }
    if (FAKE) playWithSpeechSynthesis();
    else void playWithAudio();
  }

  return (
    <section className="play-aloud" aria-labelledby="play-heading">
      <h2 id="play-heading">Listen to this letter</h2>
      <button
        type="button"
        className="big"
        onClick={handleClick}
        disabled={status === "loading"}
        aria-busy={status === "loading"}
      >
        <span aria-hidden="true">{status === "playing" ? "❚❚" : "▶"}</span>
        {status === "playing" ? "Pause" : "Play aloud"}
      </button>
      <p className="status" aria-live="polite">
        {statusText[status]}
      </p>
      <div className="hear-panel">
        <h3>What you&apos;ll hear</h3>
        <p className="hear-text">{text}</p>
      </div>
    </section>
  );
}
