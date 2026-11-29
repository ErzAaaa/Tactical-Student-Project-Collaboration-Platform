import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('applications')
    .select(
      '*, project:projects!applications_project_id_fkey(id, title, category, status, deadline)'
    )
    .eq('applicant_id', user.id)
    .order('applied_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: 'Gagal mengambil daftar lamaran.' }, { status: 500 });
  }

  return NextResponse.json({ data });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }
  if (
    typeof body.project_id !== 'string' ||
    !body.project_id ||
    typeof body.cover_letter !== 'string' ||
    !body.cover_letter.trim() ||
    (body.github_repo_link !== undefined &&
      body.github_repo_link !== null &&
      typeof body.github_repo_link !== 'string')
  ) {
    return NextResponse.json(
      { error: 'project_id dan cover_letter wajib diisi; github_repo_link harus berupa teks.' },
      { status: 400 }
    );
  }

  const { data, error } = await supabase.rpc('create_application', {
    role_id: body.project_id,
    pitch: body.cover_letter.trim(),
  });

  if (error) {
    if (error.message.includes('Duplicate') || error.message.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Anda sudah pernah melamar proyek ini.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Gagal mengirim lamaran.' }, { status: 400 });
  }

  return NextResponse.json({ data }, { status: 201 });
}
