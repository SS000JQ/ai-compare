"use client";

import { FormEvent, useEffect, useState } from "react";

type Invitation = {
  id: string;
  code: string;
  createdAt: string;
  expiresAt: string | null;
  usedAt: string | null;
  usedBy: string | null;
};

function getStatus(invitation: Invitation): "used" | "expired" | "active" {
  if (invitation.usedAt) return "used";
  if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) return "expired";
  return "active";
}

function formatDate(iso: string | null): string {
  if (!iso) return "No expiry";
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminPage() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/admin/invitations");
    const payload = (await response.json()) as {
      success: boolean;
      data: Invitation[] | null;
      error: string | null;
    };
    if (!payload.success) {
      setError("Admin access required.");
      return;
    }
    setInvitations(payload.data ?? []);
    setError(null);
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const expiresInDays = form.get("expiresInDays");
    const response = await fetch("/api/admin/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expiresInDays: expiresInDays ? Number(expiresInDays) : undefined,
      }),
    });
    const payload = (await response.json()) as {
      success: boolean;
      data: { code: string } | null;
      error: string | null;
    };
    if (!payload.success) {
      setError(payload.error ?? "Admin access required.");
      return;
    }
    setNewCode(payload.data?.code ?? null);
    event.currentTarget.reset();
    await load();
  }

  return (
    <main className="app-shell">
      <nav className="side-nav">
        <a href="/compare">Compare</a>
        <a href="/chat">Single chat</a>
        <a href="/conversations">History</a>
        <a href="/settings">Settings</a>
        <a aria-current="page" href="/admin">
          Admin
        </a>
      </nav>
      <section className="content-surface">
        <header className="page-header">
          <p className="eyebrow">Admin</p>
          <h1>Invitations</h1>
        </header>

        {error ? <p className="form-error">{error}</p> : null}

        <form className="settings-form" onSubmit={onSubmit}>
          <label>
            Expires in (days)
            <input name="expiresInDays" type="number" min="1" placeholder="Leave empty for no expiry" />
          </label>
          <button type="submit">Generate invite code</button>
          {newCode ? (
            <p>
              Code: <strong>{newCode}</strong>
            </p>
          ) : null}
        </form>

        <div className="key-list">
          {invitations.map((invitation) => {
            const status = getStatus(invitation);
            return (
              <article key={invitation.id} className="line-item">
                <div>
                  <strong>
                    <code>{invitation.code}</code>
                  </strong>
                  <span>{status === "used" ? "已使用" : status === "expired" ? "已过期" : "未使用"}</span>
                  {invitation.expiresAt ? <small>Expires: {formatDate(invitation.expiresAt)}</small> : null}
                  <small>Created: {formatDate(invitation.createdAt)}</small>
                  {invitation.usedBy ? <small>Used by: {invitation.usedBy}</small> : null}
                </div>
              </article>
            );
          })}
          {invitations.length === 0 && !error ? <p className="empty">No invitation codes yet.</p> : null}
        </div>
      </section>
    </main>
  );
}
