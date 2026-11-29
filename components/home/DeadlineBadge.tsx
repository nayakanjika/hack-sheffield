import { daysUntil, formatDeadline, urgencyLabel } from "@/lib/items";
import { styles } from "./styles";

type Level = "emergency" | "soon" | "later";

interface Props {
  deadline: string | null;
  level: Level;
  done?: boolean;
}

/**
 * Deadline note beside the date on a card:
 * - due within 3 days: orange "Due in 2 days" badge (the only use of orange)
 * - expired: bold "Expired 2 days ago" text (the red "Expired" badge already flags it)
 * - otherwise nothing. Done items show no countdown.
 */
export default function DeadlineBadge({ deadline, level, done = false }: Props) {
  if (done) return null;
  const label = urgencyLabel(deadline);
  if (!label) return null;
  const days = daysUntil(deadline);
  if (days !== null && days < 0) return <span className={styles.overdueText}>{label}</span>;
  if (level === "soon") return <span className={`${styles.badge} ${styles.soon}`}>{label}</span>;
  // Needs attention but not expired: the red badge is the highlight; the label stays plain text.
  return <span className={styles.due}>{label}</span>;
}

/** The modal's deadline line: red for emergencies, orange when due soon, plain otherwise. */
export function DeadlineBox({ deadline, level, done = false }: Props) {
  const label = done ? "Done" : urgencyLabel(deadline);
  return (
    <p className={`${styles.deadlineBox} ${level === "later" ? styles.plain : styles[level]}`}>
      {deadline ? <time dateTime={deadline}>{formatDeadline(deadline, "long")}</time> : <span>No deadline</span>}
      {label && <span>· {label}</span>}
    </p>
  );
}
