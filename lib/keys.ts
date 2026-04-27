import type { ApiKey } from "@prisma/client";
import { z } from "zod";
import { decrypt, encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { getProvider } from "@/lib/providers/catalog";
import { validateBaseUrl } from "@/lib/providers/resolve";

export const keyInputSchema = z.object({
  providerId: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  apiKey: z.string().min(1).max(4096).optional(),
  baseUrlOverride: z.string().trim().max(500).optional().nullable(),
  capabilities: z.string().max(2000).optional().nullable(),
});

export const keyUpdateSchema = z.object({
  providerId: z.string().min(1).max(80).optional(),
  label: z.string().min(1).max(120).optional(),
  apiKey: z.string().min(1).max(4096).optional(),
  baseUrlOverride: z.string().trim().max(500).optional().nullable(),
  capabilities: z.string().max(2000).optional().nullable(),
});

export type ApiKeyPublic = {
  id: string;
  providerId: string;
  label: string;
  baseUrlOverride: string | null;
  capabilities: string | null;
  logoPath: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toPublicApiKey(key: ApiKey): ApiKeyPublic {
  return {
    id: key.id,
    providerId: key.providerId,
    label: key.label,
    baseUrlOverride: key.baseUrlOverride,
    capabilities: key.capabilities,
    logoPath: key.logoPath,
    createdAt: key.createdAt.toISOString(),
    updatedAt: key.updatedAt.toISOString(),
  };
}

function normalizeBaseUrl(providerId: string, value?: string | null): string | null {
  const provider = getProvider(providerId);
  const trimmed = value?.trim();
  if (!trimmed) {
    if (provider?.requiresBaseUrlOverride) {
      throw new Error("Base URL is required for this provider");
    }
    return null;
  }
  const normalized = validateBaseUrl(trimmed);
  if (provider?.defaultBaseUrl && normalized === provider.defaultBaseUrl) {
    return null;
  }
  return normalized;
}

export async function listApiKeys(userId: string): Promise<ApiKeyPublic[]> {
  const keys = await db.apiKey.findMany({
    where: { userId },
    orderBy: [{ providerId: "asc" }, { label: "asc" }],
  });
  return keys.map(toPublicApiKey);
}

export async function createApiKey(
  userId: string,
  input: z.infer<typeof keyInputSchema> & { apiKey: string },
): Promise<ApiKeyPublic> {
  if (!getProvider(input.providerId)) {
    throw new Error("Unknown provider");
  }

  const key = await db.apiKey.create({
    data: {
      userId,
      providerId: input.providerId,
      label: input.label,
      encryptedKey: encrypt(input.apiKey),
      baseUrlOverride: normalizeBaseUrl(input.providerId, input.baseUrlOverride),
      capabilities: input.capabilities ?? null,
    },
  });
  return toPublicApiKey(key);
}

export async function updateApiKey(
  userId: string,
  id: string,
  input: z.infer<typeof keyUpdateSchema>,
): Promise<ApiKeyPublic> {
  const existing = await db.apiKey.findFirst({ where: { id, userId } });
  if (!existing) throw new Error("API key not found");
  const providerId = input.providerId ?? existing.providerId;
  if (!getProvider(providerId)) throw new Error("Unknown provider");

  const key = await db.apiKey.update({
    where: { id: existing.id },
    data: {
      providerId,
      label: input.label ?? existing.label,
      encryptedKey: input.apiKey ? encrypt(input.apiKey) : existing.encryptedKey,
      baseUrlOverride:
        "baseUrlOverride" in input ? normalizeBaseUrl(providerId, input.baseUrlOverride) : existing.baseUrlOverride,
      capabilities: "capabilities" in input ? (input.capabilities ?? null) : existing.capabilities,
    },
  });
  return toPublicApiKey(key);
}

export async function deleteApiKey(userId: string, id: string): Promise<void> {
  const result = await db.apiKey.deleteMany({ where: { id, userId } });
  if (result.count === 0) throw new Error("API key not found");
}

export async function getDecryptedApiKey(userId: string, id: string): Promise<ApiKey & { plaintext: string }> {
  const key = await db.apiKey.findFirst({ where: { id, userId } });
  if (!key) throw new Error("API key not found");
  return { ...key, plaintext: decrypt(key.encryptedKey) };
}
