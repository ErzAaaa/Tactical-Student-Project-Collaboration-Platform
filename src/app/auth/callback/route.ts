import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

async function importPublicRepositories(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  username: string
) {
  try {
    const response = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner&sort=updated`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        cache: 'no-store',
      }
    );
    if (!response.ok) return;

    const repos = (await response.json()) as Array<{
      id: number;
      name: string;
      description: string | null;
      html_url: string;
      language: string | null;
      topics?: string[];
    }>;

    const rows = repos
      .filter((repo) => {
        if (typeof repo.html_url !== 'string') return false;
        try {
          const url = new URL(repo.html_url);
          return url.protocol === 'https:' && url.hostname === 'github.com';
        } catch {
          return false;
        }
      })
      .map((repo) => ({
        owner_id: userId,
        kind: 'github',
        title: repo.name,
        url: repo.html_url,
        level: 'verified',
        summary: (repo.description || '').slice(0, 200),
        skills: Array.from(
          new Set(
            [repo.language, ...(repo.topics ?? [])].filter(
              (skill): skill is string => typeof skill === 'string' && skill.length > 0
            )
          )
        ).slice(0, 20),
      }));

    if (rows.length > 0) {
      await supabase
        .from('pow_items')
        .upsert(rows, { onConflict: 'owner_id,url', ignoreDuplicates: false });
    }
  } catch {
    // Login remains successful when GitHub import is unavailable.
  }
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/';

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const user = data.user;
      const username =
        user.user_metadata?.user_name ||
        user.user_metadata?.preferred_username ||
        null;

      if (typeof username === 'string' && username.length > 0) {
        await importPublicRepositories(supabase, user.id, username);
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarding_completed')
        .eq('id', user.id)
        .single();

      const destination =
        !profile?.onboarding_completed ? '/onboarding' : next.startsWith('/') ? next : '/';
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth_failed`);
}