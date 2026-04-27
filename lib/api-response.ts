import { NextResponse } from "next/server";

export type ApiEnvelope<T> = {
  success: boolean;
  data: T | null;
  error: string | null;
};

export function ok<T>(data: T, init?: ResponseInit): NextResponse<ApiEnvelope<T>> {
  return NextResponse.json({ success: true, data, error: null }, init);
}

export function fail(message: string, status = 400): NextResponse<ApiEnvelope<null>> {
  return NextResponse.json({ success: false, data: null, error: message }, { status });
}

export function toPublicError(error: unknown, fallback = "Request failed"): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
