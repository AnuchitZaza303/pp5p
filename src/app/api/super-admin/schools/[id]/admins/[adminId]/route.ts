import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import { execSql, queryOne } from '@/lib/db/mysql';
import { UserRecord, writeAuditLog } from '@/lib/db/system';
import { handleApiError } from '@/lib/api-utils';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; adminId: string }> }
) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id, adminId } = await context.params;
    const body = await req.json();

    const target = await queryOne<UserRecord>(
      `SELECT * FROM users WHERE id = ? AND school_id = ? AND role = 'school_admin'`,
      [adminId, id]
    );
    if (!target) {
      return NextResponse.json({ error: 'ไม่พบบัญชีแอดมินโรงเรียนนี้' }, { status: 404 });
    }

    const full_name =
      body?.full_name !== undefined ? String(body.full_name).trim() : target.full_name;
    const email = body?.email !== undefined ? String(body.email).trim() : target.email;
    const position =
      body?.position !== undefined ? String(body.position).trim() : target.position;
    const is_active =
      body?.is_active !== undefined ? (body.is_active ? 1 : 0) : target.is_active;

    let password_hash = target.password_hash;
    if (body?.password && String(body.password).length > 0) {
      if (String(body.password).length < 6) {
        return NextResponse.json(
          { error: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' },
          { status: 400 }
        );
      }
      password_hash = bcrypt.hashSync(String(body.password), 10);
    }

    const now = new Date().toISOString();
    await execSql(
      `UPDATE users
       SET full_name = ?, email = ?, position = ?, is_active = ?, password_hash = ?, updated_at = ?
       WHERE id = ? AND school_id = ?`,
      [full_name, email, position, is_active, password_hash, now, adminId, id]
    );

    const updated = await queryOne(
      `SELECT id, school_id, username, full_name, email, role, position, is_active, created_at, updated_at FROM users WHERE id = ?`,
      [adminId]
    );

    await writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: id,
      action: 'UPDATE_SCHOOL_ADMIN',
      details: `แก้ไขบัญชีแอดมินโรงเรียน ${target.username}`,
    });

    return NextResponse.json({ admin: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; adminId: string }> }
) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id, adminId } = await context.params;

    const target = await queryOne<UserRecord>(
      `SELECT * FROM users WHERE id = ? AND school_id = ? AND role = 'school_admin'`,
      [adminId, id]
    );
    if (!target) {
      return NextResponse.json({ error: 'ไม่พบบัญชีแอดมินโรงเรียนนี้' }, { status: 404 });
    }

    const cntRow = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM users WHERE school_id = ? AND role = 'school_admin'`,
      [id]
    );
    if (Number(cntRow?.cnt ?? 0) <= 1) {
      return NextResponse.json(
        { error: 'ไม่สามารถลบได้ ต้องมีบัญชีแอดมินโรงเรียนเหลืออย่างน้อย 1 บัญชี' },
        { status: 400 }
      );
    }

    await execSql(`DELETE FROM users WHERE id = ? AND school_id = ?`, [adminId, id]);

    await writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: id,
      action: 'DELETE_SCHOOL_ADMIN',
      details: `ลบบัญชีแอดมินโรงเรียน ${target.username} (${target.full_name})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
