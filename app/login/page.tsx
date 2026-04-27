import { Suspense } from "react";
import { LoginForm } from "@/app/login/login-form";

export default function LoginPage() {
  return (
    <main className="auth-page">
      <Suspense fallback={<div className="auth-panel">Loading...</div>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
