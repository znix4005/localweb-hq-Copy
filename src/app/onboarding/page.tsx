import { redirect } from "next/navigation";

export default function OnboardingPage() {
  redirect("/login?error=Workspace%20setup%20is%20restricted%20to%20the%20LocalWeb%20HQ%20owner.");
}
