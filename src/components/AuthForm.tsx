"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase-browser";

interface AuthFormProps {
  mode: "login" | "signup";
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") ?? "/";
  const nextPath =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
  const callbackError = searchParams.get("error");

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    callbackError === "auth_callback_failed"
      ? "Authentication could not be completed. Please try again."
      : null,
  );
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isLogin = mode === "login";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setIsSubmitting(true);

    try {
      const supabase = createBrowserSupabaseClient();

      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          throw error;
        }
        router.push(nextPath);
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: displayName.trim() || undefined,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (error) {
          throw error;
        }

        if (data.session) {
          router.push(nextPath);
          router.refresh();
        } else {
          setInfoMessage(
            "Check your email to confirm your account, then sign in.",
          );
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Authentication failed.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-5 py-8">
      <div className="grid grid-cols-2 rounded-xl border border-green-200 bg-green-50 p-1">
        <Link
          href={`/login?next=${encodeURIComponent(nextPath)}`}
          className={`flex min-h-[44px] items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
            isLogin
              ? "bg-white text-green-900 shadow-xs"
              : "text-green-800 hover:text-green-900"
          }`}
        >
          Sign in
        </Link>
        <Link
          href={`/signup?next=${encodeURIComponent(nextPath)}`}
          className={`flex min-h-[44px] items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
            !isLogin
              ? "bg-white text-green-900 shadow-xs"
              : "text-green-800 hover:text-green-900"
          }`}
        >
          Sign up
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-green-900">
          {isLogin ? "Welcome back" : "Create your account"}
        </h1>
        <p className="mt-1 text-sm text-green-900">
          {isLogin
            ? "Sign in to track your points, rewards, and profile."
            : "Sign up to earn EcoScan points when you scan waste."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {!isLogin && (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="auth-name"
              className="text-xs font-semibold text-green-900"
            >
              Display name
            </label>
            <input
              id="auth-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="min-h-[48px] rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
            />
          </div>
        )}

        <div className="flex flex-col gap-1">
          <label
            htmlFor="auth-email"
            className="text-xs font-semibold text-green-900"
          >
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="min-h-[48px] rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="auth-password"
            className="text-xs font-semibold text-green-900"
          >
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            className="min-h-[48px] rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900"
          >
            {infoMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-1 flex min-h-[52px] w-full items-center justify-center rounded-xl bg-green-600 px-5 text-base font-semibold text-white shadow-sm active:bg-green-700 disabled:opacity-60"
        >
          {isSubmitting
            ? isLogin
              ? "Signing in..."
              : "Creating account..."
            : isLogin
              ? "Sign in"
              : "Sign up"}
        </button>
      </form>

      <p className="text-center text-sm text-green-900">
        {isLogin ? "Don't have an account? " : "Already have an account? "}
        <Link
          href={isLogin ? "/signup" : "/login"}
          className="inline-flex min-h-[44px] items-center px-1 font-semibold text-green-800 underline underline-offset-2"
        >
          {isLogin ? "Sign up" : "Sign in"}
        </Link>
      </p>
    </section>
  );
}
