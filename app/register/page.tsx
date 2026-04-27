"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/register-with-invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: form.get("code"),
        username: form.get("username"),
        displayName: form.get("displayName") || undefined,
        password: form.get("password"),
      }),
    });
    const payload = (await response.json()) as { success: boolean; error: string | null };
    setLoading(false);
    if (!payload.success) {
      setError(payload.error ?? "Registration failed");
      return;
    }
    router.push("/compare");
  }

  return (
    <main className="auth-page">
      <form className="auth-panel" onSubmit={onSubmit}>
        <p className="eyebrow">Invite only</p>
        <h1>Create account</h1>
        <label>
          Invitation code
          <input name="code" required />
        </label>
        <label>
          Username
          <input name="username" autoComplete="username" minLength={3} required />
        </label>
        <label>
          Display name
          <input name="displayName" />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </label>
        {error ? <p className="form-error">{error}</p> : null}
        <button disabled={loading} type="submit">
          {loading ? "Creating..." : "Create account"}
        </button>
        <a href="/login">Back to sign in</a>
      </form>
    </main>
  );
}
