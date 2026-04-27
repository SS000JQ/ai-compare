"use client";

import { SseParser, type ParsedSseEvent } from "@/lib/sse/parse";

export async function streamSse(
  response: Response,
  onEvent: (event: ParsedSseEvent) => void,
): Promise<void> {
  if (!response.body) throw new Error("Missing stream body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parser = new SseParser();

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    for (const event of parser.push(chunk)) onEvent(event);
  }

  for (const event of parser.flush()) onEvent(event);
}
