import Link from "next/link";

// Temporary home page until the drawers screen exists.
export default function Home() {
  return (
    <main>
      <h1>Cubicle</h1>
      <p>
        <Link href="/scan">Scan a letter</Link>
      </p>
    </main>
  );
}
