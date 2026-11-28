import { daysUntil, urgency, urgencyLabel, type Item } from "@/lib/items";
import { styles } from "./styles";

/**
 * Deadline note beside the date:
 * - due within 3 days: orange "Due in 2 days" badge (the only use of orange)
 * - overdue: bold "Overdue by 2 days" text (the red Emergency badge already flags it)
 * - otherwise nothing.
 */
export default function DeadlineBadge({ item }: { item: Item }) {
  const label = urgencyLabel(item.deadline);
  if (!label) return null;
  const days = daysUntil(item.deadline);
  if (days !== null && days < 0) return <span className={styles.overdueText}>{label}</span>;
  if (urgency(item) === "soon") return <span className={`${styles.badge} ${styles.soon}`}>{label}</span>;
  // Urgent but not overdue: the Emergency badge is the highlight; the label stays plain text.
  return <span className={styles.due}>{label}</span>;
}
