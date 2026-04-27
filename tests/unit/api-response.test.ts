import { describe, expect, it } from "vitest";
import { fail, ok, toPublicError } from "@/lib/api-response";

describe("api response helpers", () => {
  it("returns success and error envelopes", async () => {
    await expect(ok({ value: 1 }).json()).resolves.toEqual({
      success: true,
      data: { value: 1 },
      error: null,
    });
    const error = fail("Bad request", 400);
    expect(error.status).toBe(400);
    await expect(error.json()).resolves.toEqual({ success: false, data: null, error: "Bad request" });
  });

  it("normalizes public errors", () => {
    expect(toPublicError(new Error("Useful"))).toBe("Useful");
    expect(toPublicError("nope", "Fallback")).toBe("Fallback");
  });
});
