import { Suspense } from "react";
import Link from "next/link";
import { login } from "@/app/auth/actions";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#090d12]" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="min-h-screen bg-[#090d12] flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white">
            LocalWeb <span className="text-teal-400">HQ</span>
          </h1>
          <p className="text-gray-400 mt-2">Your business, managed smarter.</p>
        </div>

        <div className="bg-[#111820] border border-white/10 rounded-2xl p-8 shadow-xl">
          <h2 className="text-2xl font-semibold text-white">Welcome back</h2>
          <p className="text-gray-400 text-sm mt-2 mb-6">
            Sign in to access your dashboard.
          </p>

          {params.error && (
            <p className="bg-red-500/10 text-red-400 p-3 rounded-lg text-sm mb-4">
              {params.error}
            </p>
          )}

          {params.message && (
            <p className="bg-teal-500/10 text-teal-400 p-3 rounded-lg text-sm mb-4">
              {params.message}
            </p>
          )}

          <form action={login} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-300 mb-2">Email</label>
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-teal-400"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-sm text-gray-300 mb-2">Password</label>
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-teal-400"
                placeholder="Your password"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-teal-500 hover:bg-teal-400 text-[#071014] font-semibold rounded-lg py-3 transition"
            >
              Sign In
            </button>
          </form>

          <p className="text-center text-gray-400 text-sm mt-6">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="text-teal-400 hover:underline">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
