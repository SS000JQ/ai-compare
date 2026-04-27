import { describe, expect, it } from "vitest";
import { validateBaseUrl } from "@/lib/providers/resolve";

describe("validateBaseUrl", () => {
  it("allows http and https URLs", () => {
    expect(validateBaseUrl("https://example.com/v1/")).toBe("https://example.com/v1");
    expect(validateBaseUrl("http://localhost:11434/v1")).toBe("http://localhost:11434/v1");
  });

  it("rejects dangerous protocols", () => {
    expect(() => validateBaseUrl("not a url")).toThrow(/valid URL/);
    expect(() => validateBaseUrl("file:///etc/passwd")).toThrow(/http or https/);
    expect(() => validateBaseUrl("javascript:alert(1)")).toThrow(/http or https/);
  });
});
