"use client";

import { FormEvent, useEffect, useState } from "react";
import type { ProviderCatalogItem } from "@/lib/providers/catalog";

type ApiKeyPublic = {
  id: string;
  providerId: string;
  label: string;
  baseUrlOverride: string | null;
};

export default function SettingsPage() {
  const [providers, setProviders] = useState<ProviderCatalogItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyPublic[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [providerResponse, keyResponse] = await Promise.all([fetch("/api/providers"), fetch("/api/keys")]);
    const providerPayload = await providerResponse.json();
    const keyPayload = await keyResponse.json();
    if (providerPayload.success) setProviders(providerPayload.data);
    if (keyPayload.success) setKeys(keyPayload.data);
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        providerId: form.get("providerId"),
        label: form.get("label"),
        apiKey: form.get("apiKey"),
        baseUrlOverride: form.get("baseUrlOverride") || null,
      }),
    });
    const payload = (await response.json()) as { success: boolean; error: string | null };
    if (!payload.success) {
      setError(payload.error ?? "Unable to save key");
      return;
    }
    event.currentTarget.reset();
    setError(null);
    await load();
  }

  async function remove(id: string) {
    await fetch(`/api/keys/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <main className="app-shell">
      <nav className="side-nav">
        <a href="/compare">Compare</a>
        <a href="/chat">Single chat</a>
        <a href="/conversations">History</a>
        <a aria-current="page" href="/settings">
          Settings
        </a>
      </nav>
      <section className="content-surface">
        <header className="page-header">
          <p className="eyebrow">Settings</p>
          <h1>API keys</h1>
        </header>

        <form className="settings-form" onSubmit={onSubmit}>
          <label>
            Provider
            <select name="providerId" required>
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Label
            <input name="label" placeholder="My OpenAI key" required />
          </label>
          <label>
            API key
            <input name="apiKey" type="password" required />
          </label>
          <label>
            Base URL override
            <input name="baseUrlOverride" placeholder="Leave empty to use provider default" />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit">Save encrypted key</button>
        </form>

        <div className="key-list">
          {keys.map((key) => (
            <article key={key.id} className="line-item">
              <div>
                <strong>{key.label}</strong>
                <span>{key.providerId}</span>
                {key.baseUrlOverride ? <small>{key.baseUrlOverride}</small> : null}
              </div>
              <button type="button" onClick={() => void remove(key.id)}>
                Delete
              </button>
            </article>
          ))}
          {keys.length === 0 ? <p className="empty">No keys saved yet.</p> : null}
        </div>
      </section>
    </main>
  );
}
