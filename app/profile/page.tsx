import Link from "next/link";
import HomeShell from "@/components/home/HomeShell";
import { styles } from "@/components/home/styles";

// Placeholder: the "User" part of the top-bar nav lands here.
export default function ProfilePage() {
  return (
    <HomeShell>
      <div className={styles.placeholder}>
        <h1 className={styles.heading}>Your profile</h1>
        <p className={styles.muted}>Profile details will go here.</p>
        <p>
          <Link href="/home">Back to home</Link>
        </p>
      </div>
    </HomeShell>
  );
}
