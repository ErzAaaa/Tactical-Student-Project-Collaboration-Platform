import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createApplicationSchema } from '@/lib/validation';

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }
  const parsed = createApplicationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid application data.' }, { status: 400 });
  }
  const values = parsed.data;

  const { data, error } = await supabase.rpc('create_application', {
    role_id: values.project_id,
    pitch: values.cover_letter,
  });

  if (error) {
    if (error.message.includes('Duplicate') || error.message.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Anda sudah pernah melamar proyek ini.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Gagal mengirim lamaran.' }, { status: 400 });
  }

  return NextResponse.json({ data }, { status: 201 });
}
