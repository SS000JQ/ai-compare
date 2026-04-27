"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/MarkdownRenderer";
import { streamSse } from "@/components/compare/SseClient";
import type { ProviderCatalogItem } from "@/lib/providers/catalog";

type ApiKeyPublic = { id: string; providerId: string; label: string };

type ModelSelection = {
  id: string;
  providerId: string;
  apiKeyId: string | null;
  modelId: string;
};

type TrackStatus = "pending" | "streaming" | "completed" | "failed";

type TrackState = {
  trackId: string;
  providerId: string;
  modelId: string;
  status: TrackStatus;
  content: string;
  error?: string;
  colorHue?: number;
};

type Turn = {
  role: "user" | "assistant";
  content: string;
  tracks: TrackState[];
};

let slotCounter = 0;
function newSlotId() {
  slotCounter += 1;
  return `slot-${slotCounter}`;
}

const DEFAULT_SELECTION: Omit<ModelSelection, "id"> = {
  providerId: "mock",
  apiKeyId: null,
  modelId: "mock-success",
};

export function CompareClient() {
  const [providers, setProviders] = useState<ProviderCatalogItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyPublic[]>([]);
  const [slots, setSlots] = useState<ModelSelection[]>([
    { ...DEFAULT_SELECTION, id: newSlotId() },
    { ...DEFAULT_SELECTION, id: newSlotId(), modelId: "mock-fail" },
  ]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [activeTracks, setActiveTracks] = useState<TrackState[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("Compare two concise answers.");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void Promise.all([fetch("/api/providers"), fetch("/api/keys")]).then(
      async ([providerResponse, keyResponse]) => {
        const providerPayload = await providerResponse.json();
        const keyPayload = await keyResponse.json();
        if (providerPayload.success) setProviders(providerPayload.data);
        if (keyPayload.success) setKeys(keyPayload.data);
      },
    );
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeTracks, turns]);

  const updateActiveTrack = useCallback(
    (trackId: string, updater: (t: TrackState) => TrackState) => {
      setActiveTracks((current) =>
        current.map((t) => (t.trackId === trackId ? updater(t) : t)),
      );
    },
    [],
  );

  function addSlot() {
    setSlots((current) => [
      ...current,
      { ...DEFAULT_SELECTION, id: newSlotId() },
    ]);
  }

  function removeSlot(slotId: string) {
    setSlots((current) => current.filter((s) => s.id !== slotId));
  }

  function updateSlot(slotId: string, patch: Partial<Omit<ModelSelection, "id">>) {
    setSlots((current) =>
      current.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
    );
  }

  function getProviderModels(providerId: string): string[] {
    return providers.find((p) => p.id === providerId)?.defaultModels ?? [];
  }

  function getProviderKeys(providerId: string): ApiKeyPublic[] {
    return keys.filter((k) => k.providerId === providerId);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running) return;

    const selections = slots.map((s) => ({
      providerId: s.providerId,
      apiKeyId: s.apiKeyId,
      modelId: s.modelId,
    }));

    const freshTracks: TrackState[] = [];
    setActiveTracks([]);
    setRunning(true);

    const body = conversationId
      ? { conversationId, message, selections }
      : { message, selections };

    const response = await fetch("/api/chat/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const userContent = message;
    setMessage("");

    await streamSse(response, (eventData) => {
      if (eventData.event === "conversation") {
        const data = eventData.data as { conversationId: string };
        setConversationId(data.conversationId);
      }
      if (eventData.event === "track-start") {
        const data = eventData.data as {
          trackId: string;
          providerId: string;
          modelId: string;
          colorHue?: number;
        };
        const track: TrackState = {
          ...data,
          status: "streaming",
          content: "",
        };
        freshTracks.push(track);
        setActiveTracks((current) => [...current, track]);
      }
      if (eventData.event === "track-delta") {
        const data = eventData.data as { trackId: string; text: string };
        updateActiveTrack(data.trackId, (t) => ({
          ...t,
          content: t.content + data.text,
        }));
      }
      if (eventData.event === "track-done") {
        const data = eventData.data as { trackId: string };
        updateActiveTrack(data.trackId, (t) => ({ ...t, status: "completed" }));
      }
      if (eventData.event === "track-error") {
        const data = eventData.data as { trackId: string; error: string };
        updateActiveTrack(data.trackId, (t) => ({
          ...t,
          status: "failed",
          error: data.error,
        }));
      }
      if (eventData.event === "all-done") {
        setActiveTracks((final) => {
          setTurns((current) => [
            ...current,
            { role: "user", content: userContent, tracks: [] },
            { role: "assistant", content: "", tracks: final },
          ]);
          return [];
        });
        setRunning(false);
      }
    });

    setRunning(false);
  }

  function startFresh() {
    setTurns([]);
    setConversationId(null);
    setActiveTracks([]);
    setMessage("Compare two concise answers.");
  }

  const providerMap = Object.fromEntries(providers.map((p) => [p.id, p]));

  return (
    <div className="compare-root">
      <aside className="compare-sidebar">
        <div className="compare-sidebar-header">
          <span className="eyebrow">Models</span>
          <button
            type="button"
            className="btn-ghost"
            onClick={addSlot}
            disabled={running}
          >
            + Add
          </button>
        </div>

        {slots.map((slot, index) => {
          const provider = providerMap[slot.providerId];
          const models = getProviderModels(slot.providerId);
          const slotKeys = getProviderKeys(slot.providerId);

          return (
            <div key={slot.id} className="slot-card">
              <div className="slot-header">
                <span className="slot-index">#{index + 1}</span>
                {slots.length > 1 && (
                  <button
                    type="button"
                    className="btn-remove"
                    onClick={() => removeSlot(slot.id)}
                    disabled={running}
                    aria-label="Remove model"
                  >
                    ×
                  </button>
                )}
              </div>

              <label>
                Provider
                <select
                  value={slot.providerId}
                  disabled={running}
                  onChange={(e) => {
                    const newProvider = e.target.value;
                    const firstModel =
                      providers.find((p) => p.id === newProvider)
                        ?.defaultModels[0] ?? "";
                    updateSlot(slot.id, {
                      providerId: newProvider,
                      modelId: firstModel,
                      apiKeyId: null,
                    });
                  }}
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Model
                {models.length > 0 ? (
                  <select
                    value={slot.modelId}
                    disabled={running}
                    onChange={(e) =>
                      updateSlot(slot.id, { modelId: e.target.value })
                    }
                  >
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="__custom__">Custom…</option>
                  </select>
                ) : (
                  <input
                    value={slot.modelId}
                    disabled={running}
                    onChange={(e) =>
                      updateSlot(slot.id, { modelId: e.target.value })
                    }
                    placeholder="model-id"
                  />
                )}
              </label>

              {models.includes(slot.modelId) ||
              slot.modelId === "mock-success" ||
              slot.modelId === "mock-fail" ? null : (
                <label>
                  Custom model ID
                  <input
                    value={slot.modelId}
                    disabled={running}
                    onChange={(e) =>
                      updateSlot(slot.id, { modelId: e.target.value })
                    }
                    placeholder="e.g. gpt-4o"
                  />
                </label>
              )}

              {provider?.requiresBaseUrlOverride ? (
                <label>
                  Base URL
                  <input
                    placeholder="https://your-endpoint/v1"
                    disabled={running}
                  />
                </label>
              ) : null}

              <label>
                API key
                <select
                  value={slot.apiKeyId ?? ""}
                  disabled={running}
                  onChange={(e) =>
                    updateSlot(slot.id, {
                      apiKeyId: e.target.value || null,
                    })
                  }
                >
                  <option value="">Mock / no key</option>
                  {slotKeys.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          );
        })}
      </aside>

      <div className="compare-main">
        <div className="compare-history">
          {turns.map((turn, index) =>
            turn.role === "user" ? (
              <div key={index} className="history-user">
                <span className="eyebrow">You</span>
                <p>{turn.content}</p>
              </div>
            ) : (
              <div key={index} className="history-assistant">
                <div className="compare-grid">
                  {turn.tracks.map((track) => (
                    <TrackCard key={track.trackId} track={track} />
                  ))}
                </div>
              </div>
            ),
          )}

          {activeTracks.length > 0 && (
            <div className="history-assistant">
              <div className="compare-grid">
                {activeTracks.map((track) => (
                  <TrackCard key={track.trackId} track={track} />
                ))}
              </div>
            </div>
          )}

          {turns.length === 0 && activeTracks.length === 0 && (
            <div className="compare-empty">
              <p className="empty">
                Configure models in the sidebar and send a message to start
                comparing.
              </p>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <form className="compare-composer" onSubmit={onSubmit}>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            placeholder="Ask all models…"
            required
            disabled={running}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="compare-composer-actions">
            {conversationId && (
              <button
                type="button"
                className="btn-ghost"
                onClick={startFresh}
                disabled={running}
              >
                New conversation
              </button>
            )}
            <button type="submit" disabled={running || !message.trim()}>
              {running ? "Streaming…" : conversationId ? "Follow up" : "Compare"}
            </button>
          </div>
          {conversationId && (
            <p className="compare-turn-hint">
              ⌘/Ctrl + Enter to send · {turns.filter((t) => t.role === "user").length} turn(s) in this conversation
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

function statusLabel(status: TrackStatus): string {
  if (status === "streaming") return "●";
  if (status === "completed") return "✓";
  if (status === "failed") return "✗";
  return "○";
}

function TrackCard({ track }: { track: TrackState }) {
  const hue = track.colorHue ?? 0;
  return (
    <article
      className="model-card"
      style={{ borderTopColor: `hsl(${hue} 60% 45%)` }}
    >
      <header>
        <div className="model-card-meta">
          <strong>{track.modelId}</strong>
          <span>{track.providerId}</span>
        </div>
        <span
          className={`track-status track-status--${track.status}`}
          title={track.status}
        >
          {statusLabel(track.status)}
        </span>
      </header>
      {track.error ? (
        <p className="form-error">{track.error}</p>
      ) : (
        <MarkdownRenderer source={track.content || " "} />
      )}
    </article>
  );
}
