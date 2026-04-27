import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { db } from "@/lib/db";
import { saveUploadedFile, validateUpload } from "@/lib/files";

describe("file validation", () => {
  let userId = "";
  let originalCwd = "";
  let tempDir = "";

  beforeAll(async () => {
    originalCwd = process.cwd();
    tempDir = await mkdtemp(path.join(os.tmpdir(), "compare-upload-"));
    process.chdir(tempDir);
    const user = await db.user.create({
      data: { username: `file_${Date.now()}`, passwordHash: "unused" },
    });
    userId = user.id;
  });

  afterAll(async () => {
    process.chdir(originalCwd);
    await db.user.deleteMany({ where: { id: userId } });
    await rm(tempDir, { recursive: true, force: true });
  });

  it("allows supported image and PDF types", () => {
    expect(() => validateUpload(new File(["x"], "a.png", { type: "image/png" }))).not.toThrow();
    expect(() => validateUpload(new File(["x"], "a.pdf", { type: "application/pdf" }))).not.toThrow();
  });

  it("rejects unsupported and oversized files", () => {
    expect(() => validateUpload(new File(["x"], "a.txt", { type: "text/plain" }))).toThrow(/Unsupported/);
    const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "a.png", { type: "image/png" });
    expect(() => validateUpload(large)).toThrow(/too large/);
  });

  it("saves uploads under generated storage paths", async () => {
    const saved = await saveUploadedFile(
      userId,
      new File(["hello"], "../danger.png", { type: "image/png" }),
    );
    expect(saved.storagePath).toMatch(/^uploads\//);
    expect(saved.storagePath).not.toContain("danger");
    expect(saved.filename).toBe("danger.png");
  });
});
