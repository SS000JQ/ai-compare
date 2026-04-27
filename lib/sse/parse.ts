export type ParsedSseEvent = {
  event: string;
  data: unknown;
};

export class SseParser {
  private buffer = "";

  push(chunk: string): ParsedSseEvent[] {
    this.buffer += chunk;
    const parts = this.buffer.split("\n\n");
    this.buffer = parts.pop() ?? "";
    return parts.map(parsePart).filter((event): event is ParsedSseEvent => event !== null);
  }

  flush(): ParsedSseEvent[] {
    if (!this.buffer.trim()) return [];
    const event = parsePart(this.buffer);
    this.buffer = "";
    return event ? [event] : [];
  }
}

function parsePart(part: string): ParsedSseEvent | null {
  const lines = part.split(/\r?\n/);
  let event = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trimStart());
    }
  }

  if (dataLines.length === 0) return null;
  const rawData = dataLines.join("\n");
  try {
    return { event, data: JSON.parse(rawData) };
  } catch {
    return { event, data: rawData };
  }
}
