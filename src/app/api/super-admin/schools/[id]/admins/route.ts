import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import { getSystemDb, SchoolRecord, writeAuditLog } from '@/lib/db/system';
import { handleApiError } from '@/lib/api-utils';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id } = await context.params;
    const db = getSystemDb();

    const school = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(id) as unknown as
      | SchoolRecord
      | undefined;
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    const admins = db
      .prepare(
        `SELECT id, school_id, username, full_name, email, role, position, is_active, created_at, updated_at
         FROM users WHERE school_id = ? AND role = 'school_admin'
         ORDER BY created_at ASC`
      )
      .all(id);

    const staffCountRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM users WHERE school_id = ? AND role != 'school_admin'`
      )
      .get(id) as { cnt: number };

    return NextResponse.json({
      school,
      admins,
      staffCount: staffCountRow?.cnt ?? 0,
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
    const db = getSystemDb();

    const school = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(id) as unknown as
      | SchoolRecord
      | undefined;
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

    const dup = db.prepare(`SELECT id FROM users WHERE username = ?`).get(username);
    if (dup) {
      return NextResponse.json({ error: 'Username นี้ถูกใช้งานแล้ว' }, { status: 409 });
    }

    const adminId = crypto.randomUUID();
    const now = new Date().toISOString();
    const hash = bcrypt.hashSync(password, 10);

    db.prepare(`
      INSERT INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'school_admin', ?, '[]', ?, 1, ?, ?)
    `).run(adminId, id, username, full_name, email, position, hash, now, now);

    const created = db
      .prepare(
        `SELECT id, school_id, username, full_name, email, role, position, is_active, created_at, updated_at FROM users WHERE id = ?`
      )
      .get(adminId);

    writeAuditLog({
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
