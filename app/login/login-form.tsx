"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: form.get("username"),
        password: form.get("password"),
      }),
    });
    const payload = (await response.json()) as { success: boolean; error: string | null };
    setLoading(false);
    if (!payload.success) {
      setError(payload.error ?? "Login failed");
      return;
    }
    router.push(searchParams.get("next") || "/compare");
  }

  return (
    <form className="auth-panel" onSubmit={onSubmit}>
      <p className="eyebrow">Compare</p>
      <h1>Sign in</h1>
      <label>
        Username
        <input name="username" autoComplete="username" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" minLength={8} required />
      </label>
      {error ? <p className="form-error">{error}</p> : null}
      <button disabled={loading} type="submit">
        {loading ? "Signing in..." : "Sign in"}
      </button>
      <a href="/register">Register with an invitation code</a>
    </form>
  );
}
