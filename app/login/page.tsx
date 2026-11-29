"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { ErrorText } from "@/components/ui";

export default function LoginPage() {
  const { sb, userId } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "create">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (userId) router.replace("/");
  }, [userId, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "create" && password.length < 8) {
      setError("Use at least 8 characters for the password.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "create") {
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (!data.session) {
          const { error: e2 } = await sb.auth.signInWithPassword({ email: email.trim(), password });
          if (e2) throw e2;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
      router.replace("/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/already has its account/i.test(msg)) setError("This app already has its account. Sign in instead.");
      else if (/already registered/i.test(msg)) setError("That email already has an account. Sign in instead.");
      else if (/invalid login credentials/i.test(msg)) setError("Email or password is not right. Please try again.");
      else setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      <div className="hello">
        <div className="brand" aria-hidden="true">
          <i className="c" />
          <i className="m" />
          <i className="y" />
          <i className="k" />
        </div>
        <h1>Ink Print Studio</h1>
        <p className="muted">See what each product really earns after materials, time and overhead.</p>
      </div>
      <form className="body" onSubmit={submit} style={{ paddingTop: 16 }}>
        <div className="segmented" role="group" aria-label="Sign in or create account">
          <button type="button" aria-pressed={mode === "signin"} onClick={() => setMode("signin")}>
            Sign in
          </button>
          <button type="button" aria-pressed={mode === "create"} onClick={() => setMode("create")}>
            Create account
          </button>
        </div>
        {mode === "create" && <p className="help">The app has one account: yours. Create it once, then just sign in.</p>}
        <div className="field">
          <label className="label" htmlFor="email">
            Email
          </label>
          <div className="input">
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="password">
            Password
          </label>
          <div className="input">
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={mode === "create" ? "new-password" : "current-password"}
              required
              minLength={mode === "create" ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>
        <ErrorText>{error}</ErrorText>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "One moment…" : mode === "create" ? "Create my account" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
