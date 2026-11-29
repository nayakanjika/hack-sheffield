import type { ReactNode } from "react";
import TopBar, { type TopBarMode } from "./TopBar";
import { styles } from "./styles";

interface Props {
  children: ReactNode;
  mode?: TopBarMode;
  /** Shown in the bar after "Cubicle" (e.g. "Letters", "Backup", "Carer view"). */
  section?: string;
  /** Carer pages: whether there's an Auth0 session (shows "Log out"). */
  carerLoggedIn?: boolean;
}

/** Warehouse-style page: full-width dark bar, then the page's own content in <main>. */
export default function HomeShell({ children, mode = "user", section, carerLoggedIn = false }: Props) {
  return (
    <div className={styles.page}>
      <TopBar mode={mode} section={section} carerLoggedIn={carerLoggedIn} />
      <div className={styles.inner}>
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
