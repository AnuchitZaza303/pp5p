import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSystemDb, UserRecord, UserRole, writeAuditLog } from '@/lib/db/system';
import { handleApiError } from '@/lib/api-utils';

const ALLOWED_SCHOOL_ROLES: UserRole[] = ['school_admin', 'academic', 'teacher'];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { ctx, school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin'],
      body?.schoolId
    );

    const db = getSystemDb();
    const target = db
      .prepare(`SELECT * FROM users WHERE id = ? AND school_id = ?`)
      .get(id, school.id) as unknown as UserRecord | undefined;

    if (!target) {
      return NextResponse.json({ error: 'ไม่พบผู้ใช้งานในโรงเรียนนี้' }, { status: 404 });
    }

    const full_name = body?.full_name !== undefined ? String(body.full_name).trim() : target.full_name;
    const email = body?.email !== undefined ? String(body.email).trim() : target.email;
    const position = body?.position !== undefined ? String(body.position).trim() : target.position;
    const role =
      body?.role && ALLOWED_SCHOOL_ROLES.includes(body.role) ? (body.role as UserRole) : target.role;
    const is_active =
      body?.is_active !== undefined ? (body.is_active ? 1 : 0) : target.is_active;
    const assigned_class_ids = Array.isArray(body?.assigned_class_ids)
      ? JSON.stringify(body.assigned_class_ids)
      : target.assigned_class_ids;
    const password_hash =
      body?.password && String(body.password).length > 0
        ? bcrypt.hashSync(String(body.password), 10)
        : target.password_hash;

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE users
      SET full_name = ?, email = ?, role = ?, position = ?, assigned_class_ids = ?, password_hash = ?, is_active = ?, updated_at = ?
      WHERE id = ? AND school_id = ?
    `).run(full_name, email, role, position, assigned_class_ids, password_hash, is_active, now, id, school.id);

    const updated = db
      .prepare(
        `SELECT id, school_id, username, full_name, email, role, position, assigned_class_ids, is_active, created_at, updated_at
         FROM users WHERE id = ?`
      )
      .get(id);

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: school.id,
      action: 'UPDATE_SCHOOL_USER',
      details: `อัปเดตบัญชี ${target.username}`,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const { ctx, school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin'],
      requestedSchoolId
    );

    if (ctx.user.id === id) {
      return NextResponse.json({ error: 'ไม่สามารถลบบัญชีที่กำลังเข้าสู่ระบบอยู่ได้' }, { status: 400 });
    }

    const db = getSystemDb();
    const target = db
      .prepare(`SELECT * FROM users WHERE id = ? AND school_id = ?`)
      .get(id, school.id) as unknown as UserRecord | undefined;

    if (!target) {
      return NextResponse.json({ error: 'ไม่พบผู้ใช้งานในโรงเรียนนี้' }, { status: 404 });
    }

    db.prepare(`DELETE FROM users WHERE id = ? AND school_id = ?`).run(id, school.id);

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: school.id,
      action: 'DELETE_SCHOOL_USER',
      details: `ลบบัญชี ${target.username} ออกจากโรงเรียน ${school.name}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
