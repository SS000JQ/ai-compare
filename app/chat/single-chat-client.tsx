"use client";

import { FormEvent, useEffect, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/MarkdownRenderer";
import { streamSse } from "@/components/compare/SseClient";
import type { ProviderCatalogItem } from "@/lib/providers/catalog";

type ApiKeyPublic = { id: string; providerId: string; label: string };

export function SingleChatClient() {
  const [providers, setProviders] = useState<ProviderCatalogItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyPublic[]>([]);
  const [content, setContent] = useState("");
  const [status, setStatus] = useState("idle");

  useEffect(() => {
    void Promise.all([fetch("/api/providers"), fetch("/api/keys")]).then(async ([providerResponse, keyResponse]) => {
      const providerPayload = await providerResponse.json();
      const keyPayload = await keyResponse.json();
      if (providerPayload.success) setProviders(providerPayload.data);
      if (keyPayload.success) setKeys(keyPayload.data);
    });
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setContent("");
    setStatus("streaming");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/chat/single", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        providerId: form.get("providerId"),
        apiKeyId: form.get("apiKeyId") || null,
        modelId: form.get("modelId"),
        message: form.get("message"),
      }),
    });

    await streamSse(response, (eventData) => {
      if (eventData.event === "delta") {
        const data = eventData.data as { text: string };
        setContent((current) => current + data.text);
      }
      if (eventData.event === "done") setStatus("completed");
      if (eventData.event === "error") setStatus("failed");
    });
  }

  return (
    <section className="chat-layout">
      <form className="composer-panel" onSubmit={onSubmit}>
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
          API key
          <select name="apiKeyId">
            <option value="">Mock or no key</option>
            {keys.map((key) => (
              <option key={key.id} value={key.id}>
                {key.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Model ID
          <input name="modelId" defaultValue="mock-success" required />
        </label>
        <label>
          Message
          <textarea name="message" rows={4} defaultValue="Explain why shared context matters." required />
        </label>
        <button type="submit">Send</button>
      </form>
      <article className="model-card">
        <div className="card-status">{status}</div>
        <MarkdownRenderer source={content || "Response will stream here."} />
      </article>
    </section>
  );
}
