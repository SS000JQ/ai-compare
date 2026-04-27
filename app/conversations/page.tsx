"use client";

import { useEffect, useState } from "react";

type Conversation = {
  id: string;
  title: string | null;
  updatedAt: string;
  layoutMode: string;
};

export default function ConversationsPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/conversations")
      .then((r) => r.json())
      .then((payload) => {
        if (payload.success) setConversations(payload.data);
      })
      .finally(() => setLoading(false));
  }, []);

  async function remove(id: string) {
    await fetch(`/api/conversations/${id}`, { method: "DELETE" });
    setConversations((current) => current.filter((c) => c.id !== id));
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <main className="app-shell">
      <nav className="side-nav">
        <a href="/compare">Compare</a>
        <a href="/chat">Single chat</a>
        <a aria-current="page" href="/conversations">
          History
        </a>
        <a href="/settings">Settings</a>
        <a href="/admin">Admin</a>
      </nav>
      <section className="content-surface">
        <header className="page-header">
          <p className="eyebrow">Saved</p>
          <h1>Conversations</h1>
        </header>

        {loading && <p className="empty">Loading…</p>}

        {!loading && conversations.length === 0 && (
          <p className="empty">No conversations yet. Start a comparison!</p>
        )}

        <div className="key-list">
          {conversations.map((c) => (
            <article key={c.id} className="line-item">
              <div>
                <strong>{c.title ?? "Untitled"}</strong>
                <span>{formatDate(c.updatedAt)}</span>
              </div>
              <div className="conversation-actions">
                <a
                  href={`/compare?conversationId=${c.id}`}
                  className="btn-link"
                >
                  Continue
                </a>
                <button
                  type="button"
                  className="btn-remove"
                  onClick={() => void remove(c.id)}
                  aria-label="Delete conversation"
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
