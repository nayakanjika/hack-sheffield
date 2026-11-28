"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Processing from "@/components/Processing";
import ScanButton from "@/components/ScanButton";
import { scanLetter } from "@/lib/api";
import { compressImage } from "@/lib/image";
import { getSettings } from "@/lib/settings";

const PENDING_KEY = "cubicle.pending";

type Phase =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "sending" }
  | { kind: "done"; sender: string }
  | { kind: "offline" }
  | { kind: "error" };

export default function ScanPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Free the preview's object URL when it changes or the page unmounts.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const busy = phase.kind === "preparing" || phase.kind === "sending";

  function reset() {
    setPhase({ kind: "idle" });
    setPreviewUrl(null);
  }

  async function handleFile(file: File) {
    if (!navigator.onLine) {
      // TODO: queue the photo and scan it when the connection comes back.
      setPhase({ kind: "offline" });
      return;
    }

    try {
      setPhase({ kind: "preparing" });
      const image = await compressImage(file);
      setPreviewUrl(URL.createObjectURL(image));

      setPhase({ kind: "sending" });
      const { language, readingLevel } = getSettings();
      const { runId, proposal } = await scanLetter(image, language, readingLevel);

      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ runId, proposal }));
      setPhase({ kind: "done", sender: proposal.sender });
      router.push("/approve");
    } catch (error) {
      console.error(error);
      setPhase({ kind: "error" });
    }
  }

  let status = "";
  if (phase.kind === "preparing") status = "Getting your photo ready…";
  else if (phase.kind === "done") status = `Done. We've read your letter from ${phase.sender}.`;
  else if (phase.kind === "offline") status = "No signal. We'll read this when you're back online.";

  const finished = phase.kind === "done" || phase.kind === "offline";
  const showButton = phase.kind === "idle" || phase.kind === "preparing";

  return (
    <main aria-busy={busy}>
      <h1>Scan a letter</h1>
      <p>Take a clear photo of the whole letter, in good light.</p>

      {showButton && <ScanButton busy={busy} onFile={handleFile} />}

      <p className={phase.kind === "done" ? "status success" : "status"} aria-live="polite">
        {status}
      </p>

      {phase.kind === "sending" && <Processing />}

      {phase.kind === "error" && (
        <>
          <p role="alert" className="alert">
            Sorry, something went wrong reading that photo. Please try again.
          </p>
          <ScanButton busy={false} label="Try again" onFile={handleFile} />
        </>
      )}

      {phase.kind === "offline" && (
        <button type="button" className="secondary" onClick={reset}>
          Take another photo
        </button>
      )}

      {previewUrl && !finished && (
        // eslint-disable-next-line @next/next/no-img-element -- local blob preview
        <img className="preview" src={previewUrl} alt="Your photo of the letter" />
      )}
    </main>
  );
}
