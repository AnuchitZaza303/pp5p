import { NextResponse } from 'next/server';
import { AuthError } from './auth';

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดภายในระบบ';
  console.error('[API Error]', err);
  return NextResponse.json({ error: message }, { status: 400 });
}
