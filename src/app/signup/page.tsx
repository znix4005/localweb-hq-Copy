import { Suspense } from "react";
import Link from "next/link";
import { signup } from "@/app/auth/actions";

export default function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#090d12]" />}>
      <SignupContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SignupContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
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
          <h2 className="text-2xl font-semibold text-white">Create account</h2>
          <p className="text-gray-400 text-sm mt-2 mb-6">
            Get started with your LocalWeb HQ workspace.
          </p>

          {params.error && (
            <p className="bg-red-500/10 text-red-400 p-3 rounded-lg text-sm mb-4">
              {params.error}
            </p>
          )}

          <form action={signup} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-300 mb-2">Full name</label>
              <input
                name="fullName"
                type="text"
                required
                autoComplete="name"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-teal-400"
                placeholder="Your name"
              />
            </div>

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
                minLength={8}
                autoComplete="new-password"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-teal-400"
                placeholder="At least 8 characters"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-teal-500 hover:bg-teal-400 text-[#071014] font-semibold rounded-lg py-3 transition"
            >
              Create Account
            </button>
          </form>

          <p className="text-center text-gray-400 text-sm mt-6">
            Already have an account?{" "}
            <Link href="/login" className="text-teal-400 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
