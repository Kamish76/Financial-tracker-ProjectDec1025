"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { OrgFinanceLogoMark } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabaseClient";
import { signInWithEmailPassword } from "./actions";
import { signUpWithEmailPassword } from "./signup-actions";

type AuthMode = "signin" | "signup" | "reset";

function AuthForm() {
  const searchParams = useSearchParams();
  const nextParam =
    searchParams.get("next") ||
    searchParams.get("redirect") ||
    searchParams.get("redirectTo");
  const initialMode: AuthMode =
    searchParams.get("mode") === "signup"
      ? "signup"
      : searchParams.get("mode") === "reset"
        ? "reset"
        : "signin";

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isSignUp = mode === "signup";
  const isReset = mode === "reset";

  const disabled = useMemo(() => {
    if (status === "submitting") return true;
    if (!email.trim()) return true;
    if (!isReset && !password) return true;
    return false;
  }, [email, password, status, isReset]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setStatus("idle");
    setError(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus("submitting");
    setError(null);
    setSuccessMessage(null);

    if (isReset) {
      const redirectTo = `${window.location.origin}/auth/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo }
      );

      if (resetError) {
        setError(resetError.message ?? "Unable to send password reset email. Try again.");
        setStatus("idle");
        return;
      }

      setSuccessMessage(
        "If an account exists for that email, a password reset link has been sent. Check your inbox."
      );
      setStatus("idle");
      return;
    }

    if (isSignUp) {
      const result = await signUpWithEmailPassword(email.trim(), password);

      if (result?.error) {
        setError(result.error);
        setStatus("idle");
        return;
      }

      setSuccessMessage("Account created! Check your email to verify, then sign in.");
      setStatus("idle");
      setEmail("");
      setPassword("");
      setMode("signin");
      return;
    }

    const result = await signInWithEmailPassword(email.trim(), password, nextParam || undefined);

    if (result?.error) {
      setError(result.error);
      setStatus("idle");
      return;
    }

    setStatus("done");
  };

  const handleGoogle = async () => {
    if (status === "submitting") return;
    setStatus("submitting");
    setError(null);
    setSuccessMessage(null);

    const callbackBase = `${typeof window !== "undefined" ? window.location.origin : ""}/auth/callback`;
    const redirectTo = nextParam
      ? `${callbackBase}?next=${encodeURIComponent(nextParam)}`
      : callbackBase;
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
      },
    });

    if (oauthError) {
      setError(oauthError.message ?? "Google sign-in failed. Try again.");
      setStatus("idle");
    }
  };

  const asideTitle = isSignUp
    ? "Start tracking shared treasuries and personal wallets."
    : isReset
      ? "Recover access to your OrgFinance account."
      : "Sign in to your organizations and personal wallet.";

  const asideSubtitle = isSignUp
    ? "Create a free account to manage team budgets, member reimbursements, and personal sub-accounts in one ledger."
    : isReset
      ? "Enter the email linked to your account and we will send a secure link to choose a new password."
      : "Track organization cashflow, out-of-pocket reimbursements, and personal sub-accounts from any device.";

  return (
    <div className="grid min-h-screen gap-6 p-4 lg:grid-cols-[minmax(280px,380px)_1fr] lg:p-6">
      <aside className="order-2 lg:order-1 relative overflow-hidden rounded-2xl border border-border/70 bg-slate-950 text-white">
        <div className="relative z-10 flex h-full flex-col justify-between p-6 sm:p-8 lg:p-10">
          <div>
            <div className="inline-flex items-center gap-2.5 text-sm font-semibold text-white">
              <OrgFinanceLogoMark className="h-5 w-5" dark />
              <span>OrgFinance</span>
            </div>
            <h1 className="mt-6 max-w-sm text-2xl font-semibold leading-tight text-white sm:text-3xl text-balance">
              {asideTitle}
            </h1>
            <p className="mt-3 max-w-sm text-sm leading-6 text-slate-300">
              {asideSubtitle}
            </p>
          </div>

          <ul className="mt-8 space-y-3 text-sm text-slate-200">
            {[
              "Shared team treasuries & member reimbursements",
              "Private Personal Wallet with custom sub-accounts",
              "Real-time ledger with receipt & bill itemizer",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <section className="order-1 lg:order-2 flex flex-col items-center justify-center">
        <div className="mb-3 flex w-full max-w-2xl justify-end">
          <ThemeToggle />
        </div>
        <Card className="w-full max-w-2xl border-border/70 bg-card shadow-sm">
          <CardHeader className="space-y-2 border-b border-border/60 pb-6">
            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-2xl font-semibold leading-none tracking-tight text-foreground">
                {isReset ? "Reset password" : isSignUp ? "Create account" : "Sign in"}
              </h2>
              {isReset ? (
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent-strong hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  Back to sign in
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode(isSignUp ? "signin" : "signup")}
                  className="text-xs font-semibold text-accent-strong hover:underline"
                >
                  {isSignUp ? "Have an account? Sign in" : "Need an account? Sign up"}
                </button>
              )}
            </div>
            <CardDescription className="max-w-xl text-sm sm:text-base">
              {isReset
                ? "We'll email you a secure password reset link."
                : isSignUp
                  ? "Create your OrgFinance account to get started."
                  : "Enter the email and password for your OrgFinance account."}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 sm:p-8">
            <form className="space-y-5" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="email" className="flex items-center gap-2 text-foreground">
                  <Mail className="h-4 w-4 text-accent-strong" aria-hidden />
                  Email address
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setStatus("idle");
                    setError(null);
                    setSuccessMessage(null);
                  }}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>

              {!isReset && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="password" className="flex items-center gap-2 text-foreground">
                      <LockKeyhole className="h-4 w-4 text-accent-strong" aria-hidden />
                      Password
                    </Label>
                    {!isSignUp && (
                      <button
                        type="button"
                        onClick={() => switchMode("reset")}
                        className="text-xs font-semibold text-accent-strong hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setStatus("idle");
                        setError(null);
                        setSuccessMessage(null);
                      }}
                      placeholder="••••••••"
                      autoComplete={isSignUp ? "new-password" : "current-password"}
                      minLength={isSignUp ? 6 : undefined}
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden />
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {isSignUp
                      ? "Use at least 6 characters. We never store plaintext passwords."
                      : "Your credentials are encrypted in transit and at rest."}
                  </p>
                </div>
              )}

              <div className="space-y-3 pt-1">
                <Button type="submit" className="w-full" disabled={disabled}>
                  {status === "submitting"
                    ? isReset
                      ? "Sending reset link..."
                      : isSignUp
                        ? "Creating account..."
                        : "Signing in..."
                    : status === "done"
                      ? "Signed in"
                      : isReset
                        ? "Send reset link"
                        : isSignUp
                          ? "Create account"
                          : "Sign in"}
                  <ArrowRight
                    className={cn(
                      "ml-2 h-4 w-4 transition",
                      status !== "submitting" && "translate-x-0.5"
                    )}
                    aria-hidden
                  />
                </Button>
                {mode === "signin" && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleGoogle}
                    disabled={status === "submitting"}
                  >
                    Continue with Google
                  </Button>
                )}
              </div>

              {error ? (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400"
                >
                  {error}
                </div>
              ) : null}

              {successMessage ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
                >
                  {successMessage}
                </div>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading...</div>}>
      <AuthForm />
    </Suspense>
  );
}
