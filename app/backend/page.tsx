import Link from "next/link";
import HomeShell from "@/components/home/HomeShell";
import { styles } from "@/components/home/styles";

// Placeholder: the "Backend" part of the top-bar nav lands here (admin / backend view).
export default function BackendPage() {
  return (
    <HomeShell>
      <div className={styles.placeholder}>
        <h1 className={styles.heading}>Backend</h1>
        <p className={styles.muted}>The admin and backend view will go here.</p>
        <p>
          <Link href="/home">Back to home</Link>
        </p>
      </div>
    </HomeShell>
  );
}
