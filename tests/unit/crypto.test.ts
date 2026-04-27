import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/lib/crypto";

describe("crypto", () => {
  it("round trips plaintext without exposing it", () => {
    process.env.APP_SECRET = "0123456789abcdef0123456789abcdef";
    const encrypted = encrypt("sk-test-secret");
    expect(encrypted).toMatch(/^v1:/);
    expect(encrypted).not.toContain("sk-test-secret");
    expect(decrypt(encrypted)).toBe("sk-test-secret");
  });

  it("uses a random IV for the same plaintext", () => {
    process.env.APP_SECRET = "0123456789abcdef0123456789abcdef";
    expect(encrypt("same")).not.toBe(encrypt("same"));
  });

  it("rejects malformed ciphertext", () => {
    process.env.APP_SECRET = "0123456789abcdef0123456789abcdef";
    expect(() => decrypt("v1:not:valid:base64")).toThrow("Unable to decrypt value");
  });

  it("rejects decryption with a different secret", () => {
    process.env.APP_SECRET = "0123456789abcdef0123456789abcdef";
    const encrypted = encrypt("secret");
    process.env.APP_SECRET = "fedcba9876543210fedcba9876543210";
    expect(() => decrypt(encrypted)).toThrow("Unable to decrypt value");
  });

  it("fails fast when APP_SECRET is empty", () => {
    delete process.env.APP_SECRET;
    expect(() => encrypt("secret")).toThrow(/APP_SECRET/);
  });
});
