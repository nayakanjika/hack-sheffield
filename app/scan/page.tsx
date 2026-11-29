"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Processing from "@/components/Processing";
import ScanButton from "@/components/ScanButton";
import { scanLetter } from "@/lib/api";
import { prepareUpload } from "@/lib/image";
import { savePending } from "@/lib/pending";
import { addToQueue } from "@/lib/queue";
import { getSettings } from "@/lib/settings";

/** Shown after the user cancels on the Approve screen (/scan?cancelled=1). */
function CancelledNotice({ hidden }: { hidden: boolean }) {
  const params = useSearchParams();
  if (hidden || params.get("cancelled") !== "1") return null;
  return <p className="notice">Cancelled. Nothing was saved.</p>;
}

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
    try {
      setPhase({ kind: "preparing" });
      const image = await prepareUpload(file);
      if (image.type.startsWith("image/")) setPreviewUrl(URL.createObjectURL(image)); // no <img> preview for a PDF
      const { language, readingLevel } = getSettings();

      if (!navigator.onLine) {
        await addToQueue(image, language, readingLevel);
        setPhase({ kind: "offline" });
        return;
      }

      setPhase({ kind: "sending" });
      const { runId, proposal } = await scanLetter(image, language, readingLevel);

      savePending({ runId, proposal });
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
      <Suspense fallback={null}>
        <CancelledNotice hidden={phase.kind !== "idle"} />
      </Suspense>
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
