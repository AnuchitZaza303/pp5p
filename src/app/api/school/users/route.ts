import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSystemDb, UserRecord, UserRole, writeAuditLog } from '@/lib/db/system';
import { handleApiError } from '@/lib/api-utils';

const ALLOWED_SCHOOL_ROLES: UserRole[] = ['school_admin', 'academic', 'teacher'];

export async function GET(req: NextRequest) {
  try {
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );

    const db = getSystemDb();
    const users = db
      .prepare(
        `SELECT id, school_id, username, full_name, email, role, position, assigned_class_ids, is_active, created_at, updated_at
         FROM users WHERE school_id = ? ORDER BY created_at DESC`
      )
      .all(school.id);

    return NextResponse.json({ school, users });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { ctx, school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin'],
      body?.schoolId
    );

    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');
    const full_name = String(body?.full_name || '').trim();
    const email = String(body?.email || '').trim();
    const role = String(body?.role || 'teacher') as UserRole;
    const position = String(body?.position || '').trim();
    const assigned_class_ids = JSON.stringify(Array.isArray(body?.assigned_class_ids) ? body.assigned_class_ids : []);

    if (!username || !password || !full_name) {
      return NextResponse.json({ error: 'กรุณากรอกชื่อผู้ใช้งาน รหัสผ่าน และชื่อ-สกุล' }, { status: 400 });
    }
    if (!ALLOWED_SCHOOL_ROLES.includes(role)) {
      return NextResponse.json({ error: 'บทบาทผู้ใช้งานไม่ถูกต้อง' }, { status: 400 });
    }

    const db = getSystemDb();
    const existing = db.prepare(`SELECT id FROM users WHERE username = ?`).get(username);
    if (existing) {
      return NextResponse.json({ error: 'ชื่อผู้ใช้งาน (Username) นี้ถูกใช้ไปแล้ว' }, { status: 409 });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const hash = bcrypt.hashSync(password, 10);

    db.prepare(`
      INSERT INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(id, school.id, username, full_name, email, role, position, assigned_class_ids, hash, now, now);

    const created = db
      .prepare(
        `SELECT id, school_id, username, full_name, email, role, position, assigned_class_ids, is_active, created_at, updated_at
         FROM users WHERE id = ?`
      )
      .get(id) as unknown as Omit<UserRecord, 'password_hash'>;

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: school.id,
      action: 'CREATE_SCHOOL_USER',
      details: `สร้างบัญชี ${created.username} (${created.role}) ในโรงเรียน ${school.name}`,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
