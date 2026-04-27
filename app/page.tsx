export default function Home() {
  return (
    <main className="home-page">
      <section>
        <p className="eyebrow">Self-hosted AI comparison</p>
        <h1>Compare</h1>
        <p>
          Bring your own API keys, save them encrypted, and compare responses from multiple
          providers in parallel.
        </p>
        <div className="home-actions">
          <a href="/compare">Open compare</a>
          <a href="/settings">Add API keys</a>
        </div>
      </section>
    </main>
  );
}
