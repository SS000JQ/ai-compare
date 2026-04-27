import { describe, expect, it } from "vitest";
import { buildTrackMessagesFromRows } from "@/lib/chat/message-builder";

describe("message builder", () => {
  it("uses shared user turns but only the current track assistant history", () => {
    const built = buildTrackMessagesFromRows({
      systemPrompt: "Be concise",
      turns: [
        { idx: 1, content: "Question 1" },
        { idx: 2, content: "Question 2" },
      ],
      messages: [
        { turnIdx: 1, role: "assistant", status: "done", content: "Track A answer" },
        { turnIdx: 2, role: "assistant", status: "streaming", content: "Incomplete" },
      ],
    });

    expect(built.messages).toEqual([
      { role: "system", content: "Be concise" },
      { role: "user", content: "Question 1" },
      { role: "assistant", content: "Track A answer" },
      { role: "user", content: "Question 2" },
    ]);
  });
});
