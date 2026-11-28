import { urgency, urgencyLabel } from "@/lib/items";
import { styles } from "./styles";

/** "Overdue by 2 days" (red) or "Due in 3 days" (yellow); nothing when it's more than a week off. */
export default function DeadlineBadge({ deadline }: { deadline: string }) {
  const level = urgency(deadline);
  const label = urgencyLabel(deadline);
  if (level === "later" || !label) return null;
  return <span className={`${styles.badge} ${styles[level]}`}>{label}</span>;
}
