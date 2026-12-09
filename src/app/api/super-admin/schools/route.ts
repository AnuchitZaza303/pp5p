import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import {
  ensureSchoolSlugSchema,
  getSiteSettings,
  getSystemDb,
  registerSchoolWithAdmin,
  SchoolRecord,
  writeAuditLog,
} from '@/lib/db/system';
import { getSchoolFolderStats } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const db = getSystemDb();
    ensureSchoolSlugSchema(db);

    const schools = db
      .prepare(`SELECT * FROM schools ORDER BY created_at DESC`)
      .all() as unknown as SchoolRecord[];

    const userCounts = db
      .prepare(`SELECT school_id, COUNT(*) AS cnt FROM users WHERE school_id IS NOT NULL GROUP BY school_id`)
      .all() as Array<{ school_id: string; cnt: number }>;
    const countMap = new Map(userCounts.map((r) => [r.school_id, r.cnt]));

    const adminCounts = db
      .prepare(
        `SELECT school_id, COUNT(*) AS cnt FROM users WHERE school_id IS NOT NULL AND role = 'school_admin' GROUP BY school_id`
      )
      .all() as Array<{ school_id: string; cnt: number }>;
    const adminCountMap = new Map(adminCounts.map((r) => [r.school_id, r.cnt]));

    const enriched = schools.map((s) => ({
      ...s,
      userCount: countMap.get(s.id) ?? 0,
      adminCount: adminCountMap.get(s.id) ?? 0,
      folderStats: getSchoolFolderStats(s.folder_name),
    }));

    return NextResponse.json({
      actor: ctx.user,
      schools: enriched,
      siteSettings: getSiteSettings(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const body = await req.json();

    const school_code = String(body?.school_code || '').trim();
    const name = String(body?.name || '').trim();
    const admin_username = String(body?.admin_username || '').trim();
    const admin_password = String(body?.admin_password || '');
    const admin_full_name = String(body?.admin_full_name || '').trim();

    if (!school_code || !name || !admin_username || !admin_password || !admin_full_name) {
      return NextResponse.json(
        { error: 'กรุณากรอกข้อมูลรหัสโรงเรียน ชื่อโรงเรียน และบัญชีแอดมินโรงเรียนให้ครบถ้วน' },
        { status: 400 }
      );
    }

    const result = registerSchoolWithAdmin({
      school_code,
      name,
      folder_name: body?.folder_name,
      slug: body?.slug,
      affiliation: body?.affiliation,
      subdistrict: body?.subdistrict,
      district: body?.district,
      province: body?.province,
      admin_username,
      admin_password,
      admin_full_name,
      admin_email: body?.admin_email,
      admin_position: body?.admin_position,
    });

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: result.school.id,
      action: 'CREATE_SCHOOL',
      details: `ลงทะเบียนโรงเรียน ${result.school.name} (${result.school.school_code}) และสร้างโฟลเดอร์ ${result.school.folder_name} อัตโนมัติ`,
    });

    return NextResponse.json(
      {
        school: {
          ...result.school,
          userCount: 1,
          adminCount: 1,
          folderStats: getSchoolFolderStats(result.school.folder_name),
        },
        adminUser: result.adminUser,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
