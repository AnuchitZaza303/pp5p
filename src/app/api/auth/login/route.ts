import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getSystemDb, SchoolRecord, UserRecord, writeAuditLog } from '@/lib/db/system';
import { setSessionCookie, signSessionToken } from '@/lib/auth';
import { ensureDemoSeedData } from '@/lib/seed';
import { handleApiError } from '@/lib/api-utils';

export async function POST(req: NextRequest) {
  try {
    ensureDemoSeedData();
    const body = await req.json();
    const portal =
      body?.portal === 'super_admin' || body?.portal === 'school' || body?.portal === 'unified'
        ? body.portal
        : 'unified';
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');
    const expectedSchoolId = body?.expectedSchoolId ? String(body.expectedSchoolId).trim() : null;

    if (portal === 'school' && !expectedSchoolId) {
      return NextResponse.json(
        { error: 'กรุณาเข้าสู่ระบบผ่านลิงก์เฉพาะของโรงเรียนท่าน' },
        { status: 400 }
      );
    }
    if (!username || !password) {
      return NextResponse.json({ error: 'กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน' }, { status: 400 });
    }

    const db = getSystemDb();
    const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username) as unknown as
      | UserRecord
      | undefined;

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return NextResponse.json({ error: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' }, { status: 401 });
    }

    if (!user.is_active) {
      return NextResponse.json({ error: 'บัญชีผู้ใช้งานนี้ถูกระงับการใช้งาน' }, { status: 403 });
    }

    // Strict portal separation when signing in via dedicated portal URLs
    if (portal === 'super_admin') {
      if (user.role !== 'super_admin') {
        return NextResponse.json(
          { error: 'หน้านี้สำหรับผู้ดูแลระบบกลางเท่านั้น ผู้ใช้งานโรงเรียนกรุณาเข้าผ่านลิงก์เฉพาะของโรงเรียน' },
          { status: 403 }
        );
      }
    } else if (portal === 'school') {
      if (user.role === 'super_admin') {
        return NextResponse.json(
          { error: 'บัญชีผู้ดูแลระบบกลางไม่สามารถเข้าสู่ระบบในหน้าโรงเรียนได้ กรุณาเข้าผ่านหน้า /super-admin/login' },
          { status: 403 }
        );
      }
      if (!user.school_id || user.school_id !== expectedSchoolId) {
        return NextResponse.json(
          { error: 'บัญชีนี้ไม่ได้สังกัดโรงเรียนนี้ กรุณาเข้าสู่ระบบผ่านลิงก์ของโรงเรียนท่าน' },
          { status: 403 }
        );
      }
    }

    const resolvedScope = user.role === 'super_admin' ? 'super_admin' : 'school';

    let school: SchoolRecord | null = null;
    if (user.school_id) {
      school =
        (db.prepare(`SELECT * FROM schools WHERE id = ?`).get(user.school_id) as unknown as
          | SchoolRecord
          | undefined) ?? null;
      if (!school || school.status !== 'active') {
        return NextResponse.json({ error: 'บัญชีโรงเรียนนี้ถูกระงับการใช้งานหรือถูกลบแล้ว' }, { status: 403 });
      }
    } else if (resolvedScope === 'school') {
      return NextResponse.json({ error: 'บัญชีนี้ไม่ได้ผูกกับโรงเรียนใด' }, { status: 403 });
    }

    const token = await signSessionToken({
      portal: resolvedScope,
      userId: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
      schoolId: user.school_id,
    });
    await setSessionCookie(resolvedScope, token);

    writeAuditLog({
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      schoolId: user.school_id,
      action: resolvedScope === 'super_admin' ? 'LOGIN_SUPER_ADMIN' : 'LOGIN_SCHOOL',
      details: `เข้าสู่ระบบผ่าน ${portal}`,
    });

    const { password_hash: _, ...safeUser } = user;
    return NextResponse.json({
      user: safeUser,
      school,
      redirectTo:
        resolvedScope === 'super_admin'
          ? '/super-admin'
          : `/${school?.folder_name || school?.slug || 'school'}`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
