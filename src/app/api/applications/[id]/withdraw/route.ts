import { NextResponse } from 'next/server';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(_request: Request, _params: RouteContext) {
  return NextResponse.json(
    { error: 'Withdrawing applications is not available.' },
    { status: 409 }
  );
}
