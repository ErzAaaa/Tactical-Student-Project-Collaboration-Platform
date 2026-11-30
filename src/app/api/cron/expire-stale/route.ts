import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const secret = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  if (!process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json(
      { error: "Scheduler is not configured." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    { error: "Scheduler service is not enabled." },
    { status: 503 }
  );
}
