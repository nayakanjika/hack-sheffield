import { WarningIcon } from "./icons";
import { styles } from "./styles";

/** Red "Emergency" badge. Always icon + word, so it never relies on colour alone. */
export default function EmergencyBadge() {
  return (
    <span className={`${styles.badge} ${styles.emergency}`}>
      <WarningIcon className={styles.badgeIcon} />
      Emergency
    </span>
  );
}
