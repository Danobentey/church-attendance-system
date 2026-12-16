"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import { createClient } from "@/app/lib/supabase/client";
import { loginErrorMessage } from "@/app/lib/login-error";
import { Eye, EyeOff, LogIn, AlertCircle } from "lucide-react";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(loginErrorMessage(signInError));
        setLoading(false);
        return;
      }

      if (!data.session) {
        setError("Login failed. Please try again.");
        setLoading(false);
        return;
      }

      // Record login event — userId is derived server-side from the session
      try {
        await fetch("/api/audit/login", { method: "POST" });
      } catch (e) {
        console.error("Failed to log login event", e);
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (cause) {
      setError(loginErrorMessage(cause instanceof Error ? cause : {}));
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8">
        <div className="mb-7 flex items-center gap-3"><div className="relative h-12 w-12 overflow-hidden rounded-xl border border-zinc-200 bg-white"><Image src="/Church_Logo.jpeg" alt="" fill sizes="48px" className="object-contain" priority /></div><div><p className="text-sm font-semibold text-zinc-900">COC Ikeja</p><p className="mt-1 text-xs text-zinc-500">Staff workspace</p></div></div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Welcome back</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-500">Sign in to manage services, attendance, and your church community.</p>
      </div>
      <form className="space-y-5" onSubmit={onSubmit}>
        <div><label htmlFor="email" className="field-label">Email address</label><input id="email" name="email" type="email" autoComplete="username" required autoFocus value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-12 w-full rounded-lg border border-zinc-400 bg-white px-3 text-base" placeholder="you@church.org" /></div>
        <div><label htmlFor="password" className="field-label">Password</label><div className="relative"><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-12 w-full rounded-lg border border-zinc-400 bg-white pl-3 pr-14 text-base" /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((current) => !current)} className="ui-icon-button absolute right-0.5 top-1/2 -translate-y-1/2 text-zinc-500">{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button></div></div>
        {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle size={17} aria-hidden="true" className="mt-0.5 shrink-0" />{error}</div>}
        <button type="submit" disabled={loading} className="ui-button ui-button-primary min-h-12 w-full">{loading ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none" /> : <LogIn size={17} aria-hidden="true" />}{loading ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="mt-6 text-center text-xs leading-relaxed text-zinc-500">Need help signing in? Contact your church administrator.</p>
    </div>
  );
}
