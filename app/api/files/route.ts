import { fail, ok } from "@/lib/api-response";
import { AuthError, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveUploadedFile } from "@/lib/files";

export async function GET() {
  try {
    const user = await requireUser();
    return ok(
      await db.uploadedFile.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        select: { id: true, filename: true, mimeType: true, sizeBytes: true, createdAt: true },
      }),
    );
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Unable to list files", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return fail("Missing file", 400);
    const saved = await saveUploadedFile(user.id, file);
    return ok(
      {
        id: saved.id,
        filename: saved.filename,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        createdAt: saved.createdAt,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail(error instanceof Error ? error.message : "Unable to upload file", 400);
  }
}
