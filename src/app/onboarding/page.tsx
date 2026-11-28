import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createOrganization } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";

export default function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#090d12]" />}>
      <OnboardingContent searchParams={searchParams} />
    </Suspense>
  );
}

async function OnboardingContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (membership) redirect("/");

  return (
    <main className="min-h-screen bg-[#090d12] flex items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white">
            LocalWeb <span className="text-teal-400">HQ</span>
          </h1>
          <p className="text-gray-400 mt-2">Set up your agency workspace.</p>
        </div>

        <div className="bg-[#111820] border border-white/10 rounded-2xl p-8 shadow-xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-400">First-time setup</p>
          <h2 className="text-2xl font-semibold text-white mt-2">Create your workspace</h2>
          <p className="text-gray-400 text-sm mt-2 mb-6">
            This is your agency workspace. You can manage your customers and websites from here.
          </p>

          {params.error && (
            <p className="bg-red-500/10 text-red-400 p-3 rounded-lg text-sm mb-4">
              {params.error}
            </p>
          )}

          <form action={createOrganization} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-300 mb-2" htmlFor="organizationName">
                Agency or workspace name
              </label>
              <input
                id="organizationName"
                name="organizationName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                defaultValue="LocalWeb HQ"
                className="w-full bg-[#090d12] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-teal-400"
                placeholder="Your agency name"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-teal-500 hover:bg-teal-400 text-[#071014] font-semibold rounded-lg py-3 transition"
            >
              Create Workspace
            </button>
          </form>
          <p className="text-center text-gray-500 text-xs mt-6">
            Signed in as {user.email}
          </p>
        </div>
      </div>
    </main>
  );
}
