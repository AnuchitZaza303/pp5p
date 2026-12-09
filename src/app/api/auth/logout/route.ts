import { NextRequest, NextResponse } from 'next/server';
import { AuthScope, clearSessionCookie } from '@/lib/auth';

export async function POST(req: NextRequest) {
  let scope: AuthScope | undefined;
  try {
    const body = await req.json();
    if (body?.scope === 'super_admin' || body?.scope === 'school') {
      scope = body.scope;
    }
  } catch {
    // empty body -> clears both
  }
  await clearSessionCookie(scope);
  return NextResponse.json({ ok: true });
}
