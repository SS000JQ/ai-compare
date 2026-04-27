import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";

const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const PDF_MAX_BYTES = 25 * 1024 * 1024;

const MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export function validateUpload(file: File): void {
  if (!MIME_EXT[file.type]) {
    throw new Error("Unsupported file type");
  }
  const maxSize = file.type === "application/pdf" ? PDF_MAX_BYTES : IMAGE_MAX_BYTES;
  if (file.size > maxSize) {
    throw new Error("File is too large");
  }
}

export async function saveUploadedFile(userId: string, file: File) {
  validateUpload(file);
  const extension = MIME_EXT[file.type] ?? ".bin";
  const randomName = `${randomBytes(16).toString("hex")}${extension}`;
  const relativePath = path.join("uploads", userId, randomName);
  const storagePath = path.join(process.cwd(), "data", relativePath);
  await mkdir(path.dirname(storagePath), { recursive: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(storagePath, bytes);

  return db.uploadedFile.create({
    data: {
      userId,
      filename: path.basename(file.name || "upload"),
      mimeType: file.type,
      sizeBytes: file.size,
      storagePath: relativePath.replace(/\\/g, "/"),
    },
  });
}
