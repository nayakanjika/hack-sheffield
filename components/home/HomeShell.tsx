import type { ReactNode } from "react";
import TopBar from "./TopBar";
import { styles } from "./styles";

/** Light page, top bar, then the page's own content in <main>. Shared by /home, /profile, /backend and /carer-view. */
export default function HomeShell({ children, mode = "user" }: { children: ReactNode; mode?: "user" | "carer" | "guest" }) {
  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <TopBar mode={mode} />
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
