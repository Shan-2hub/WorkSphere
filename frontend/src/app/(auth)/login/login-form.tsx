"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight, Loader2, Workflow } from "lucide-react";
import { authService } from "@/features/auth/auth.service";
import { loginSchema } from "@/features/auth/auth.validation";
import { getSafeNextPath } from "@/lib/navigation/safe-next-path";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setFieldErrors({});

    const validation = loginSchema.safeParse({ email, password });

    if (!validation.success) {
      const errors: typeof fieldErrors = {};

      for (const issue of validation.error.issues) {
        const field = issue.path[0];

        if (field === "email" && !errors.email) {
          errors.email = issue.message;
        }

        if (field === "password" && !errors.password) {
          errors.password = issue.message;
        }
      }

      setFieldErrors(errors);
      return;
    }

    setLoading(true);

    try {
      await authService.login(validation.data);
      const nextPath = new URLSearchParams(window.location.search).get("next");
      router.push(getSafeNextPath(nextPath));
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8fc] flex">
      {/* Left branding panel */}
      <section className="hidden lg:flex lg:w-[48%] bg-[#111827] text-white p-12 xl:p-16 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.07]">
          <div className="absolute -top-20 -right-20 w-96 h-96 rounded-full border-[40px] border-white" />
          <div className="absolute bottom-10 -left-28 w-80 h-80 rounded-full border-[30px] border-white" />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-500 flex items-center justify-center">
            <Workflow size={24} />
          </div>
          <span className="text-xl font-bold tracking-tight">WorkSphere</span>
        </div>

        <div className="relative z-10 max-w-lg">
          <div className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 text-sm text-indigo-200 mb-6">
            Work smarter. Together.
          </div>

          <h1 className="text-4xl xl:text-5xl font-semibold leading-tight tracking-tight">
            Your team&apos;s work,
            <span className="block text-indigo-400 mt-2"> all in one place.</span>
          </h1>

          <p className="mt-6 text-lg leading-8 text-gray-300">
            Bring projects, people, tasks, and progress together.
            Make work visible. Keep everyone moving.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-3">
            {[
              ["Projects", "Organized"],
              ["Teams", "Connected"],
              ["Progress", "Visible"],
            ].map(([title, subtitle]) => (
              <div
                key={title}
                className="rounded-xl border border-white/10 bg-white/5 p-4"
              >
                <p className="font-medium text-white">{title}</p>
                <p className="text-sm text-gray-400 mt-1">{subtitle}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-sm text-gray-400">
          © 2026 WorkSphere. Built for teams that get things done.
        </p>
      </section>

      {/* Login panel */}
      <section className="flex-1 flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-10 justify-center">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Workflow size={22} />
            </div>
            <span className="text-xl font-bold text-gray-900">WorkSphere</span>
          </div>

          <div className="mb-8">
            <p className="text-sm font-semibold text-indigo-600 mb-3">
              WELCOME BACK
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-gray-900">
              Sign in to your account
            </h2>
            <p className="text-gray-500 mt-3">
              Enter your credentials to access your workspace.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={loading}
                className={`w-full rounded-xl border ${
                  fieldErrors.email ? "border-red-400" : "border-gray-200"
                } bg-white px-4 py-3 text-gray-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 disabled:opacity-60`}
              />
              {fieldErrors.email && (
                <p className="mt-1.5 text-sm text-red-600">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  disabled={loading}
                  className={`w-full rounded-xl border ${
                    fieldErrors.password ? "border-red-400" : "border-gray-200"
                  } bg-white px-4 py-3 pr-12 text-gray-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 disabled:opacity-60`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((previous) => !previous)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-1"
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1.5 text-sm text-red-600">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-7">
            Don&apos;t have an account?{" "}
            <a
              href="/register"
              className="font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Create account
            </a>
          </p>

          <p className="text-center text-xs text-gray-400 mt-10">
            Secure access to your WorkSphere workspace
          </p>
        </div>
      </section>
    </main>
  );
}
