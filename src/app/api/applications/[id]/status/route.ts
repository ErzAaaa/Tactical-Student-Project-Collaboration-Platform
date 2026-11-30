import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { ApplicationStatus } from '@/types/database';
import { decideApplicationSchema } from '@/lib/validation';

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }
  const parsed = decideApplicationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Status lamaran tidak valid.' }, { status: 400 });
  }
  const values = parsed.data;
  if (!decisionStatuses.includes(values.status as CreatorDecision)) {
    return NextResponse.json({ error: 'Status lamaran tidak valid.' }, { status: 400 });
  }
  const status = values.status as CreatorDecision;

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
      action === 'decline' && typeof values.rejection_reason === 'string'
        ? values.rejection_reason.trim().split(' — ')[0]
        : null,
    note:
      action === 'decline' && typeof values.rejection_reason === 'string'
        ? values.rejection_reason.trim().includes(' — ')
          ? values.rejection_reason.trim().split(' — ').slice(1).join(' — ')
          : null
        : null,
  });

  if (error) {
    return NextResponse.json({ error: 'Gagal memperbarui status lamaran.' }, { status: 400 });
  }
  return NextResponse.json({ data });
}
