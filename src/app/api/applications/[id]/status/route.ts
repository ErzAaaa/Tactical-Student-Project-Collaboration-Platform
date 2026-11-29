import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { ApplicationStatus } from '@/types/database';

type RouteContext = { params: Promise<{ id: string }> };
type CreatorDecision = Extract<ApplicationStatus, 'shortlisted' | 'accepted' | 'rejected'>;
const decisionStatuses: CreatorDecision[] = ['shortlisted', 'accepted', 'rejected'];

export async function PATCH(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  }

  let body: { status?: unknown; rejection_reason?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }
  if (typeof body.status !== 'string' || !decisionStatuses.includes(body.status as CreatorDecision)) {
    return NextResponse.json({ error: 'Status lamaran tidak valid.' }, { status: 400 });
  }
  if (
    body.rejection_reason !== undefined &&
    body.rejection_reason !== null &&
    typeof body.rejection_reason !== 'string'
  ) {
    return NextResponse.json({ error: 'rejection_reason harus berupa teks.' }, { status: 400 });
  }
  const status = body.status as CreatorDecision;

  const action =
    status === 'shortlisted'
      ? 'shortlist'
      : status === 'accepted'
        ? 'accept'
        : 'decline';
  const { data, error } = await supabase.rpc('decide_application', {
    application_id: id,
    action,
    template:
      action === 'decline' && typeof body.rejection_reason === 'string'
        ? body.rejection_reason.trim().split(' — ')[0]
        : null,
    note:
      action === 'decline' && typeof body.rejection_reason === 'string'
        ? body.rejection_reason.trim().includes(' — ')
          ? body.rejection_reason.trim().split(' — ').slice(1).join(' — ')
          : null
        : null,
  });

  if (error) {
    return NextResponse.json({ error: 'Gagal memperbarui status lamaran.' }, { status: 400 });
  }
  return NextResponse.json({ data });
}
