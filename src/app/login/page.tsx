import { Suspense } from "react";
import { login } from "@/app/auth/actions";
import { pinLogin } from "@/app/auth/pin-actions";
import { customerPortalLogin } from "@/app/auth/customer-portal-actions";

export default function LoginPage({ searchParams }: {
  searchParams: Promise<{ error?: string; message?: string; customer?: string }>;
}) {
  return <Suspense fallback={<main className="min-h-screen bg-[#090d12]" />}>
    <LoginContent searchParams={searchParams} />
  </Suspense>;
}

async function LoginContent({ searchParams }: {
  searchParams: Promise<{ error?: string; message?: string; customer?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="min-h-screen bg-[#090d12] flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white">LocalWeb <span className="text-teal-400">HQ</span></h1>
          <p className="text-gray-400 mt-2">Your business, managed smarter.</p>
        </div>
        <div className="bg-[#111820] border border-white/10 rounded-2xl p-8 shadow-xl">
          <h2 className="text-2xl font-semibold text-white">Welcome back</h2>
          <p className="text-gray-400 text-sm mt-2 mb-6">Enter your name and 4-digit PIN.</p>
          {params.error && <p className="bg-red-500/10 text-red-400 p-3 rounded-lg text-sm mb-4">{params.error}</p>}
          {params.message && <p className="bg-teal-500/10 text-teal-400 p-3 rounded-lg text-sm mb-4">{params.message}</p>}
          <form action={pinLogin} className="space-y-4">
            <label className="block">
              <span className="block text-sm text-gray-300 mb-2">Your name</span>
              <input name="displayName" required autoComplete="username" maxLength={80}
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-teal-400"
                placeholder="Enter your name" />
            </label>
            <label className="block">
              <span className="block text-sm text-gray-300 mb-2">4-digit PIN</span>
              <input name="pin" required type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4}
                autoComplete="current-password"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white tracking-[0.5em] outline-none focus:border-teal-400"
                placeholder="••••" />
            </label>
            <button type="submit" className="w-full bg-teal-500 hover:bg-teal-400 text-[#071014] font-semibold rounded-lg py-3 transition">Unlock Workspace</button>
          </form>
          <details className="mt-6 border-t border-white/10 pt-4">
            <summary className="cursor-pointer text-center text-xs text-gray-500 hover:text-gray-300">Owner sign-in</summary>
            <form action={login} className="mt-4 space-y-3">
              <input name="email" type="email" required autoComplete="email" placeholder="Owner email"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white text-sm outline-none focus:border-teal-400" />
              <input name="password" type="password" required autoComplete="current-password" placeholder="Owner password"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white text-sm outline-none focus:border-teal-400" />
              <button type="submit" className="w-full border border-white/10 text-white rounded-lg py-3 text-sm hover:bg-white/5">Sign in as owner</button>
            </form>
          </details>
          <details className="mt-6 border-t border-white/10 pt-4" open={params.customer === "1"}>
            <summary className="cursor-pointer text-center text-sm font-semibold text-teal-300 hover:text-teal-200">Customer Portal · View your website and pay invoices</summary>
            <p className="mt-3 text-center text-xs leading-5 text-gray-400">Sign in to check your website progress, view balances, and make secure payments.</p>
            <form action={customerPortalLogin} className="mt-4 space-y-3">
              <input name="email" type="email" required autoComplete="email" placeholder="Customer email address"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white text-sm outline-none focus:border-teal-400" />
              <input name="password" type="password" required autoComplete="current-password" placeholder="Password"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white text-sm outline-none focus:border-teal-400" />
              <button type="submit" className="w-full bg-teal-500 hover:bg-teal-400 text-[#071014] font-semibold rounded-lg py-3 text-sm">Sign in to Customer Portal</button>
            </form>
            <p className="mt-3 text-center text-[10px] leading-5 text-gray-500">New here? Ask your website provider to send you a portal invitation by email.</p>
          </details>
          <p className="text-center text-gray-500 text-xs mt-5">Staff accounts are created by the workspace owner.</p>
        </div>
      </div>
    </main>
  );
}
