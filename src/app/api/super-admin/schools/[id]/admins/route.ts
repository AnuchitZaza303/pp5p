import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import { execSql, queryOne, queryRows } from '@/lib/db/mysql';
import { SchoolRecord, writeAuditLog } from '@/lib/db/system';
import { handleApiError } from '@/lib/api-utils';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id } = await context.params;

    const school = await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [id]);
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    const admins = await queryRows(
      `SELECT id, school_id, username, full_name, email, role, position, is_active, created_at, updated_at
       FROM users WHERE school_id = ? AND role = 'school_admin'
       ORDER BY created_at ASC`,
      [id]
    );

    const staffCountRow = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM users WHERE school_id = ? AND role != 'school_admin'`,
      [id]
    );

    return NextResponse.json({
      school,
      admins,
      staffCount: Number(staffCountRow?.cnt ?? 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id } = await context.params;
    const body = await req.json();

    const school = await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [id]);
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');
    const full_name = String(body?.full_name || '').trim();
    const email = String(body?.email || '').trim();
    const position = String(body?.position || 'ผู้ดูแลระบบโรงเรียน').trim();

    if (!username || !password || !full_name) {
      return NextResponse.json(
        { error: 'กรุณากรอก Username รหัสผ่าน และชื่อ-สกุลให้ครบถ้วน' },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' },
        { status: 400 }
      );
    }

    const dup = await queryOne<{ id: string }>(`SELECT id FROM users WHERE username = ?`, [username]);
    if (dup) {
      return NextResponse.json({ error: 'Username นี้ถูกใช้งานแล้ว' }, { status: 409 });
    }

    const adminId = crypto.randomUUID();
    const now = new Date().toISOString();
    const hash = bcrypt.hashSync(password, 10);

    await execSql(
      `INSERT INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'school_admin', ?, '[]', ?, 1, ?, ?)`,
      [adminId, id, username, full_name, email, position, hash, now, now]
    );

    const created = await queryOne(
      `SELECT id, school_id, username, full_name, email, role, position, is_active, created_at, updated_at FROM users WHERE id = ?`,
      [adminId]
    );

    await writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: id,
      action: 'CREATE_SCHOOL_ADMIN',
      details: `เพิ่มแอดมินโรงเรียน ${school.name}: ${username} (${full_name})`,
    });

    return NextResponse.json({ admin: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
