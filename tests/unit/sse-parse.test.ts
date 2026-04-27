import { describe, expect, it } from "vitest";
import { SseParser } from "@/lib/sse/parse";

describe("SseParser", () => {
  it("handles chunk boundaries without dropping partial events", () => {
    const parser = new SseParser();
    expect(parser.push('event: track-delta\ndata: {"trackId":"a"')).toEqual([]);
    expect(parser.push(',"text":"hi"}\n\n')).toEqual([
      { event: "track-delta", data: { trackId: "a", text: "hi" } },
    ]);
  });

  it("flushes final buffered events", () => {
    const parser = new SseParser();
    expect(parser.push('event: done\ndata: {"ok":true}')).toEqual([]);
    expect(parser.flush()).toEqual([{ event: "done", data: { ok: true } }]);
  });

  it("returns raw data when JSON parsing fails and ignores empty chunks", () => {
    const parser = new SseParser();
    expect(parser.push("event: note\ndata: plain\n\n")).toEqual([{ event: "note", data: "plain" }]);
    expect(parser.push("\n\n")).toEqual([]);
  });
});
