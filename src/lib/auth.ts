import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getSystemDb, SchoolRecord, UserRecord, UserRole } from './db/system';
import { ensureDemoSeedData } from './seed';

export type AuthScope = 'super_admin' | 'school';

const SA_COOKIE_NAME = 'pp56_sa_session';
const SCHOOL_COOKIE_NAME = 'pp56_school_session';

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || 'thai-pp56-multi-school-secret-key-2569-dev'
);

export interface SessionPayload {
  portal: AuthScope;
  userId: string;
  username: string;
  fullName: string;
  role: UserRole;
  schoolId: string | null;
}

export interface AuthContext {
  user: Omit<UserRecord, 'password_hash'>;
  school: SchoolRecord | null;
}

export function cookieNameForScope(scope: AuthScope): string {
  return scope === 'super_admin' ? SA_COOKIE_NAME : SCHOOL_COOKIE_NAME;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    const portal = payload.portal === 'super_admin' ? 'super_admin' : payload.portal === 'school' ? 'school' : null;
    if (!portal) return null;
    return {
      portal,
      userId: String(payload.userId),
      username: String(payload.username),
      fullName: String(payload.fullName),
      role: payload.role as UserRole,
      schoolId: payload.schoolId ? String(payload.schoolId) : null,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(scope: AuthScope, token: string) {
  const cookieStore = await cookies();
  cookieStore.set(cookieNameForScope(scope), token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(scope?: AuthScope) {
  const cookieStore = await cookies();
  if (!scope || scope === 'super_admin') {
    cookieStore.delete(SA_COOKIE_NAME);
  }
  if (!scope || scope === 'school') {
    cookieStore.delete(SCHOOL_COOKIE_NAME);
  }
  // Also remove any legacy unified cookie
  cookieStore.delete('pp56_session');
}

export async function getAuthContext(scope: AuthScope): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieNameForScope(scope))?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  if (!session || session.portal !== scope) return null;

  const db = getSystemDb();
  let user = db
    .prepare(
      `SELECT id, school_id, username, full_name, email, role, position, assigned_class_ids, is_active, created_at, updated_at FROM users WHERE id = ?`
    )
    .get(session.userId) as unknown as Omit<UserRecord, 'password_hash'> | undefined;

  if (!user) {
    ensureDemoSeedData();
    user = db
      .prepare(
        `SELECT id, school_id, username, full_name, email, role, position, assigned_class_ids, is_active, created_at, updated_at FROM users WHERE id = ?`
      )
      .get(session.userId) as unknown as Omit<UserRecord, 'password_hash'> | undefined;
  }

  if (!user || !user.is_active) return null;

  if (scope === 'super_admin') {
    if (user.role !== 'super_admin' || user.school_id !== null) return null;
    return { user, school: null };
  }

  // School scope: reject super_admin or mismatched school
  if (user.role === 'super_admin' || !user.school_id || user.school_id !== session.schoolId) {
    return null;
  }

  const school =
    (db.prepare(`SELECT * FROM schools WHERE id = ?`).get(user.school_id) as unknown as
      | SchoolRecord
      | undefined) ?? null;

  if (!school || school.status !== 'active') {
    return null;
  }

  return { user, school };
}

export function requireRole(ctx: AuthContext | null, roles: UserRole[]): AuthContext {
  if (!ctx) {
    throw new AuthError('กรุณาเข้าสู่ระบบ', 401);
  }
  if (!roles.includes(ctx.user.role)) {
    throw new AuthError('คุณไม่มีสิทธิ์ดำเนินการนี้', 403);
  }
  return ctx;
}

export function requireSchoolContext(
  ctx: AuthContext | null,
  allowedRoles: UserRole[] = ['school_admin', 'academic', 'teacher'],
  requestedSchoolId?: string | null
): { ctx: AuthContext; school: SchoolRecord } {
  if (!ctx) {
    throw new AuthError('กรุณาเข้าสู่ระบบผ่านลิงก์ของโรงเรียน', 401);
  }

  if (!allowedRoles.includes(ctx.user.role)) {
    throw new AuthError('คุณไม่มีสิทธิ์เข้าถึงข้อมูลโรงเรียนนี้', 403);
  }
  if (!ctx.school) {
    throw new AuthError('บัญชีนี้ไม่ได้ผูกกับโรงเรียน', 403);
  }
  if (requestedSchoolId && requestedSchoolId !== ctx.school.id) {
    throw new AuthError('ไม่อนุญาตให้เข้าถึงข้อมูลของโรงเรียนอื่น', 403);
  }
  return { ctx, school: ctx.school };
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}
