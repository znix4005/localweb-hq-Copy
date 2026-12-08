import { NextResponse } from "next/server";

function disabled() {
  return NextResponse.json({ error: "Workspace user management is disabled. LocalWeb HQ uses one owner login." }, { status: 410 });
}

export async function GET() { return disabled(); }
export async function POST() { return disabled(); }
