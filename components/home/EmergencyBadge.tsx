import { daysUntil } from "@/lib/items";
import { WarningIcon } from "./icons";
import { styles } from "./styles";

/**
 * Red badge for letters that need attention: "Expired" once the deadline has passed, otherwise
 * "Needs attention soon". Always icon + words, so it never relies on colour alone.
 */
export default function EmergencyBadge({ deadline }: { deadline: string | null }) {
  const days = daysUntil(deadline);
  const expired = days !== null && days < 0;
  return (
    <span className={`${styles.badge} ${styles.emergency}`}>
      <WarningIcon className={styles.badgeIcon} />
      {expired ? "Expired" : "Needs attention soon"}
    </span>
  );
}
