// Photo -> /api/scan -> saved as "pending" for the approve screen. Same steps as app/scan,
// reusable from any screen (e.g. the home screen's Scan button).
import { scanLetter } from "./api";
import { compressImage } from "./image";
import { savePending } from "./pending";
import { addToQueue } from "./queue";
import { getSettings } from "./settings";

export type ScanOutcome = "approve" | "queued";

/** Only same-site paths, so a stored returnTo can never send the user to another website. */
export function safeReturnTo(path: string | undefined): string | undefined {
  return path && path.startsWith("/") && !path.startsWith("//") ? path : undefined;
}

/**
 * Reads the letter and leaves it ready on /approve ("approve"), or queues it when offline
 * ("queued": it's read automatically when the signal is back). Throws if the scan fails.
 * `returnTo` is where the approve screen goes afterwards (default: the letter page / Scan).
 */
export async function scanForApproval(file: File, returnTo?: string): Promise<ScanOutcome> {
  const image = await compressImage(file);
  const { language, readingLevel } = getSettings();
  if (!navigator.onLine) {
    await addToQueue(image, language, readingLevel);
    return "queued";
  }
  const { runId, proposal } = await scanLetter(image, language, readingLevel);
  savePending({ runId, proposal, returnTo: safeReturnTo(returnTo) });
  return "approve";
}
