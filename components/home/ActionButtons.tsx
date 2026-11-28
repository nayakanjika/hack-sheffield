"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CameraIcon, MicIcon } from "./icons";
import { styles } from "./styles";

type TalkState = "idle" | "starting" | "recording";

interface Props {
  onScan: (file: File) => void;
  onVoice: (blob: Blob) => void;
}

const HOLD_KEYS = new Set([" ", "Enter"]);

export default function ActionButtons({ onScan, onVoice }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [talk, setTalk] = useState<TalkState>("idle");
  const [status, setStatus] = useState({ text: "", error: false });
  const say = (text: string, error = false) => setStatus({ text, error });

  const holding = useRef(false); // true from press until release, even while the mic is starting
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  function releaseMic() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  // Let go of the microphone if the page unmounts mid-recording.
  useEffect(
    () => () => {
      holding.current = false;
      recorderRef.current?.stop();
      releaseMic();
    },
    [],
  );

  async function startTalking() {
    if (holding.current) return;
    holding.current = true;
    say("");
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      holding.current = false;
      say("Voice recording isn't supported in this browser.", true);
      return;
    }
    setTalk("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (!holding.current) {
        // Let go before the microphone was ready.
        releaseMic();
        setTalk("idle");
        return;
      }
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        releaseMic();
        setTalk("idle");
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        if (blob.size > 0) {
          say("Got it.");
          onVoice(blob);
        } else {
          say("I didn't hear anything. Hold the button while you talk.");
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setTalk("recording");
      say("Recording. Let go to stop.");
    } catch {
      holding.current = false;
      releaseMic();
      setTalk("idle");
      say("Couldn't use the microphone. Check that this site is allowed to use it.", true);
    }
  }

  function stopTalking() {
    if (!holding.current) return;
    holding.current = false;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") recorder.stop(); // onstop hands the blob on
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    // Keep receiving pointerup even if the finger slides off the button.
    event.currentTarget.setPointerCapture(event.pointerId);
    void startTalking();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!HOLD_KEYS.has(event.key)) return;
    event.preventDefault(); // no page scroll on Space, no click on Enter
    if (!event.repeat) void startTalking();
  }

  function onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (!HOLD_KEYS.has(event.key)) return;
    event.preventDefault();
    stopTalking();
  }

  const live = talk !== "idle";

  return (
    <div className={styles.actions}>
      <button type="button" className={styles.action} onClick={() => fileRef.current?.click()}>
        <CameraIcon />
        Scan
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,application/pdf"
        className={styles.hiddenInput}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so choosing the same file again still fires
          if (file) {
            say(`Got ${file.name}.`);
            onScan(file);
          }
        }}
      />

      <button
        type="button"
        className={`${styles.action} ${styles.talk} ${live ? styles.talkLive : ""}`}
        aria-describedby="talk-hint"
        onPointerDown={onPointerDown}
        onPointerUp={stopTalking}
        onPointerCancel={stopTalking}
        onLostPointerCapture={stopTalking}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={stopTalking}
        onContextMenu={(event) => event.preventDefault()}
      >
        {live ? <span className={styles.recDot} aria-hidden="true" /> : <MicIcon />}
        {talk === "recording" ? "Recording…" : talk === "starting" ? "Starting mic…" : "Hold to Talk"}
      </button>

      <p id="talk-hint" className="visually-hidden">
        Press and hold to record, with the mouse, a finger, or the Space or Enter key. Let go to stop.
      </p>
      {/* Errors use the reserved red, and always say what went wrong in words. */}
      <p role="status" aria-live="polite" className={`${styles.actionStatus} ${status.error ? styles.error : styles.muted}`}>
        {status.error && "Error: "}
        {status.text}
      </p>
    </div>
  );
}
