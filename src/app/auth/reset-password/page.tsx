"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabaseClient";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const verifyRecoverySession = async () => {
      const errorDesc = searchParams.get("error_description") || searchParams.get("error");
      if (errorDesc) {
        if (active) {
          setError(errorDesc);
          setVerifying(false);
        }
        return;
      }

      const code = searchParams.get("code");
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (exchangeError) {
          setError(
            "This password reset link is invalid or has expired. Please request a new reset email."
          );
          setVerifying(false);
          return;
        }
        setSessionReady(true);
        setVerifying(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;
      if (session) {
        setSessionReady(true);
      } else {
        setError("No active password reset session found. Please open the link from your email or request a new one.");
      }
      setVerifying(false);
    };

    verifyRecoverySession();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });

    if (updateError) {
      setError(
        updateError.message ||
          "Unable to update password. Your reset link may have expired—request a new one."
      );
      setSubmitting(false);
      return;
    }

    setSuccess("Password updated! Redirecting you to your workspaces...");
    router.push("/organizations");
    router.refresh();
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md border-border/70 bg-card shadow-sm">
        <CardHeader className="space-y-2 border-b border-border/60 pb-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-semibold text-foreground">Set a new password</h1>
            <Link
              href="/auth"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent-strong hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              Sign in
            </Link>
          </div>
          <CardDescription>
            Choose a new password for your OrgFinance account.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          {verifying ? (
            <p className="text-sm text-muted-foreground">Verifying reset link...</p>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="new-password" className="flex items-center gap-2">
                  <LockKeyhole className="h-4 w-4 text-accent-strong" aria-hidden />
                  New password
                </Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    className="pr-10"
                    disabled={!sessionReady || submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  disabled={!sessionReady || submitting}
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={!sessionReady || submitting}>
                {submitting ? "Updating password..." : "Update password"}
              </Button>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400"
                >
                  <p>{error}</p>
                  {!sessionReady && (
                    <Link
                      href="/auth?mode=reset"
                      className="mt-2 inline-block font-semibold text-accent-strong hover:underline"
                    >
                      Request a new reset link
                    </Link>
                  )}
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
                >
                  {success}
                </div>
              )}
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
