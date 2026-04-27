import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createApiKey, deleteApiKey, getDecryptedApiKey, listApiKeys, updateApiKey } from "@/lib/keys";

const username = `keys_${Date.now()}`;
let userId = "";

describe("api key helpers", () => {
  beforeAll(async () => {
    process.env.APP_SECRET = "0123456789abcdef0123456789abcdef";
    const user = await db.user.create({
      data: {
        username,
        passwordHash: "unused",
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
  });

  it("encrypts, lists without secrets, updates and deletes user-owned keys", async () => {
    const created = await createApiKey(userId, {
      providerId: "openai",
      label: "OpenAI",
      apiKey: "sk-secret-value",
      baseUrlOverride: null,
    });
    expect(created).not.toHaveProperty("encryptedKey");

    const listed = await listApiKeys(userId);
    expect(listed).toHaveLength(1);
    expect(JSON.stringify(listed)).not.toContain("sk-secret-value");

    const decrypted = await getDecryptedApiKey(userId, created.id);
    expect(decrypted.plaintext).toBe("sk-secret-value");
    expect(decrypted.encryptedKey).not.toContain("sk-secret-value");

    const updated = await updateApiKey(userId, created.id, {
      providerId: "openai",
      label: "OpenAI renamed",
      apiKey: "sk-new-secret",
      baseUrlOverride: "https://proxy.example.com/v1",
    });
    expect(updated.label).toBe("OpenAI renamed");
    expect(updated.baseUrlOverride).toBe("https://proxy.example.com/v1");

    await deleteApiKey(userId, created.id);
    await expect(getDecryptedApiKey(userId, created.id)).rejects.toThrow(/not found/);
  });

  it("requires base URL for custom provider", async () => {
    await expect(
      createApiKey(userId, {
        providerId: "custom-openai",
        label: "Custom",
        apiKey: "sk-custom",
        baseUrlOverride: null,
      }),
    ).rejects.toThrow(/Base URL/);
  });
});
