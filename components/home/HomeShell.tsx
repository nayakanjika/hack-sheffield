import type { ReactNode } from "react";
import TopBar from "./TopBar";
import { styles } from "./styles";

interface Props {
  children: ReactNode;
  mode?: "user" | "carer";
  /** Carer pages: whether there's an Auth0 session (shows "Out"). */
  carerLoggedIn?: boolean;
}

/** Light page, top bar, then the page's own content in <main>. Shared by /home, /backup, /backend and /carer. */
export default function HomeShell({ children, mode = "user", carerLoggedIn = false }: Props) {
  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <TopBar mode={mode} carerLoggedIn={carerLoggedIn} />
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
