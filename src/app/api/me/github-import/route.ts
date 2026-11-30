import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
  }

  const username =
    user.user_metadata?.user_name ||
    user.user_metadata?.preferred_username ||
    null;
  if (typeof username !== "string" || !username) {
    return NextResponse.json({ error: "GitHub username unavailable." }, { status: 200 });
  }

  try {
    const response = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner&sort=updated`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        cache: "no-store",
      }
    );
    if (!response.ok) {
      return NextResponse.json(
        { error: "GitHub import could not be completed." },
        { status: 502 }
      );
    }
    const repos = (await response.json()) as Array<{
      name: string;
      description: string | null;
      html_url: string;
      language: string | null;
      topics?: string[];
    }>;
    const rows = repos
      .filter((repo) => {
        if (typeof repo.html_url !== "string") return false;
        try {
          const url = new URL(repo.html_url);
          return url.protocol === "https:" && url.hostname === "github.com";
        } catch {
          return false;
        }
      })
      .map((repo) => ({
        owner_id: user.id,
        kind: "github",
        title: repo.name,
        url: repo.html_url,
        level: "verified",
        summary: (repo.description || "").slice(0, 200),
        skills: Array.from(
          new Set([repo.language, ...(repo.topics ?? [])].filter(
            (skill): skill is string => typeof skill === "string" && skill.length > 0
          ))
        ).slice(0, 20),
      }));

    if (rows.length > 0) {
      const { error } = await supabase
        .from("pow_items")
        .upsert(rows, { onConflict: "owner_id,url", ignoreDuplicates: false });
      if (error) {
        return NextResponse.json({ error: "Unable to save imported repositories." }, { status: 500 });
      }
    }

    return NextResponse.json({ data: { imported: rows.length } });
  } catch {
    return NextResponse.json({ error: "GitHub import could not be completed." }, { status: 502 });
  }
}
