const encoder = new TextEncoder();

export function createSseEventText(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function createSseEvent(event: string, data: unknown): Uint8Array {
  return encoder.encode(createSseEventText(event, data));
}

export function sseHeaders(): HeadersInit {
  return {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  };
}
