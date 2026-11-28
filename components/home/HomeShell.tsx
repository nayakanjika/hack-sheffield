import type { ReactNode } from "react";
import TopBar from "./TopBar";
import { styles } from "./styles";

/** Light page, top bar, then the page's own content in <main>. Shared by /home, /profile and /backend. */
export default function HomeShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <TopBar />
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
