"use client";

import { FormEvent, useEffect, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/MarkdownRenderer";
import { streamSse } from "@/components/compare/SseClient";
import type { ProviderCatalogItem } from "@/lib/providers/catalog";

type ApiKeyPublic = { id: string; providerId: string; label: string };
type TrackState = {
  trackId: string;
  providerId: string;
  modelId: string;
  status: "streaming" | "completed" | "failed";
  content: string;
  error?: string;
};

export function CompareClient() {
  const [providers, setProviders] = useState<ProviderCatalogItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyPublic[]>([]);
  const [tracks, setTracks] = useState<TrackState[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    void Promise.all([fetch("/api/providers"), fetch("/api/keys")]).then(async ([providerResponse, keyResponse]) => {
      const providerPayload = await providerResponse.json();
      const keyPayload = await keyResponse.json();
      if (providerPayload.success) setProviders(providerPayload.data);
      if (keyPayload.success) setKeys(keyPayload.data);
    });
  }, []);

  function updateTrack(trackId: string, updater: (track: TrackState) => TrackState) {
    setTracks((current) => current.map((track) => (track.trackId === trackId ? updater(track) : track)));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunning(true);
    setTracks([]);
    const form = new FormData(event.currentTarget);
    const selections = [0, 1, 2]
      .map((index) => ({
        providerId: String(form.get(`providerId-${index}`) || ""),
        apiKeyId: String(form.get(`apiKeyId-${index}`) || "") || null,
        modelId: String(form.get(`modelId-${index}`) || ""),
      }))
      .filter((selection) => selection.providerId && selection.modelId);

    const response = await fetch("/api/chat/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: form.get("message"), selections }),
    });

    await streamSse(response, (eventData) => {
      if (eventData.event === "track-start") {
        const data = eventData.data as { trackId: string; providerId: string; modelId: string };
        setTracks((current) => [...current, { ...data, status: "streaming", content: "" }]);
      }
      if (eventData.event === "track-delta") {
        const data = eventData.data as { trackId: string; text: string };
        updateTrack(data.trackId, (track) => ({ ...track, content: track.content + data.text }));
      }
      if (eventData.event === "track-done") {
        const data = eventData.data as { trackId: string };
        updateTrack(data.trackId, (track) => ({ ...track, status: "completed" }));
      }
      if (eventData.event === "track-error") {
        const data = eventData.data as { trackId: string; error: string };
        updateTrack(data.trackId, (track) => ({ ...track, status: "failed", error: data.error }));
      }
      if (eventData.event === "all-done") setRunning(false);
    });
    setRunning(false);
  }

  function selectionControls(index: number) {
    return (
      <div className="selection-row" key={index}>
        <select name={`providerId-${index}`} defaultValue="mock">
          {providers.map((provider) => (
            <option key={provider.id} value={provider.id}>
              {provider.name}
            </option>
          ))}
        </select>
        <select name={`apiKeyId-${index}`}>
          <option value="">Mock or no key</option>
          {keys.map((key) => (
            <option key={key.id} value={key.id}>
              {key.label}
            </option>
          ))}
        </select>
        <input name={`modelId-${index}`} defaultValue={index === 1 ? "mock-fail" : "mock-success"} />
      </div>
    );
  }

  return (
    <section className="compare-layout">
      <form className="composer-panel" onSubmit={onSubmit}>
        {[0, 1, 2].map(selectionControls)}
        <label>
          Prompt
          <textarea name="message" rows={4} defaultValue="Compare two concise answers." required />
        </label>
        <button disabled={running} type="submit">
          {running ? "Streaming..." : "Compare"}
        </button>
      </form>
      <div className="compare-grid">
        {tracks.map((track) => (
          <article className="model-card" key={track.trackId}>
            <header>
              <span>{track.providerId}</span>
              <strong>{track.modelId}</strong>
              <small>{track.status}</small>
            </header>
            {track.error ? <p className="form-error">{track.error}</p> : null}
            <MarkdownRenderer source={track.content || "Waiting for tokens..."} />
          </article>
        ))}
        {tracks.length === 0 ? <p className="empty">Choose models and start a comparison.</p> : null}
      </div>
    </section>
  );
}
