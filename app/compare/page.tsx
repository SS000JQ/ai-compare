import { CompareClient } from "@/app/compare/compare-client";

export default function ComparePage() {
  return (
    <main className="app-shell">
      <nav className="side-nav">
        <a aria-current="page" href="/compare">
          Compare
        </a>
        <a href="/chat">Single chat</a>
        <a href="/settings">Settings</a>
      </nav>
      <section className="content-surface">
        <header className="page-header">
          <p className="eyebrow">Multi-model</p>
          <h1>Compare</h1>
        </header>
        <CompareClient />
      </section>
    </main>
  );
}
