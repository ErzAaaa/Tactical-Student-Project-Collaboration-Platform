import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { profilePatchSchema } from '@/lib/validation';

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
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error) {
    return NextResponse.json({ error: 'Gagal mengambil profil.' }, { status: 500 });
  }

  return NextResponse.json({ data });
}

export async function PATCH(request: Request) {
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
  const parsed = profilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid profile data.' }, { status: 400 });
  }
  const values = parsed.data;

  const updates: Record<string, unknown> = {};
  for (const field of ['full_name', 'role_title', 'bio', 'institution', 'faculty'] as const) {
    if (values[field] !== undefined) {
      updates[field] = values[field];
    }
  }

  if (values.skills !== undefined) {
    updates.skills = values.skills;
  }
  if (values.privacy_consent === true) {
    updates.privacy_consent_at = new Date().toISOString();
  }
  if (values.onboarding_completed === true) {
    updates.onboarding_completed = true;
  }

  if (updates.onboarding_completed === true) {
    if (
      typeof updates.full_name !== 'string' ||
      updates.full_name.trim().length === 0 ||
      typeof updates.institution !== 'string' ||
      updates.institution.trim().length === 0 ||
      typeof updates.faculty !== 'string' ||
      updates.faculty.trim().length === 0 ||
      updates.privacy_consent_at === undefined
    ) {
      return NextResponse.json(
        { error: 'Name, institution, faculty, and privacy consent are required.' },
        { status: 400 }
      );
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'Tidak ada data profil yang dapat diperbarui.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: 'Gagal memperbarui profil.' }, { status: 500 });
  }

  return NextResponse.json({ data });
}
