import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import { queryOne } from '@/lib/db/mysql';
import { SchoolRecord, writeAuditLog } from '@/lib/db/system';
import {
  createSchoolSqlBackupBuffer,
  inspectSchoolDatabase,
  optimizeSchoolDatabase,
  repairSchoolFolders,
  resetSchoolDatabase,
} from '@/lib/db/school';
import { getSchoolFolderStats } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id } = await context.params;

    const school = await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [id]);
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    const download = req.nextUrl.searchParams.get('download') === '1';
    if (download) {
      const buffer = await createSchoolSqlBackupBuffer(school.id, school.school_code);
      const safeCode = school.school_code.replace(/[^a-zA-Z0-9_-]/g, '') || 'school';
      await writeAuditLog({
        actorId: ctx.user.id,
        actorUsername: ctx.user.username,
        actorRole: ctx.user.role,
        schoolId: id,
        action: 'BACKUP_SCHOOL_DB',
        details: `สำรองไฟล์ฐานข้อมูล MySQL (.sql) ของโรงเรียน ${school.name}`,
      });
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/sql; charset=utf-8',
          'Content-Disposition': `attachment; filename="school_${safeCode}_backup.sql"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const inspection = await inspectSchoolDatabase(school.id, school.folder_name);
    const folderStats = getSchoolFolderStats(school.folder_name);

    return NextResponse.json({
      school,
      inspection,
      folderStats,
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
    const action = String(body?.action || '');

    const school = await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [id]);
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    if (action === 'vacuum') {
      const inspection = await optimizeSchoolDatabase(school.id, school.folder_name);
      await writeAuditLog({
        actorId: ctx.user.id,
        actorUsername: ctx.user.username,
        actorRole: ctx.user.role,
        schoolId: id,
        action: 'OPTIMIZE_SCHOOL_DB',
        details: `วิเคราะห์และปรับแต่งตารางฐานข้อมูล MySQL ของโรงเรียน ${school.name}`,
      });
      return NextResponse.json({
        message: 'วิเคราะห์และปรับแต่งตารางฐานข้อมูล MySQL เรียบร้อยแล้ว',
        inspection,
        folderStats: getSchoolFolderStats(school.folder_name),
      });
    }

    if (action === 'repair_folders') {
      const repaired = repairSchoolFolders(school.folder_name);
      const inspection = await inspectSchoolDatabase(school.id, school.folder_name);
      await writeAuditLog({
        actorId: ctx.user.id,
        actorUsername: ctx.user.username,
        actorRole: ctx.user.role,
        schoolId: id,
        action: 'REPAIR_SCHOOL_FOLDER',
        details: `ตรวจสอบและซ่อมแซมโครงสร้างโฟลเดอร์โรงเรียน ${school.name}`,
      });
      return NextResponse.json({
        message:
          repaired.length > 0
            ? `ซ่อมแซมโฟลเดอร์ที่ขาดหาย (${repaired.join(', ')}) เรียบร้อยแล้ว`
            : 'โครงสร้างโฟลเดอร์และฐานข้อมูลครบถ้วนสมบูรณ์ดี',
        inspection,
        folderStats: getSchoolFolderStats(school.folder_name),
      });
    }

    if (action === 'reset_db') {
      const adminRow = await queryOne<{ full_name?: string }>(
        `SELECT full_name FROM users WHERE school_id = ? AND role = 'school_admin' ORDER BY created_at ASC LIMIT 1`,
        [id]
      );

      const inspection = await resetSchoolDatabase(school.id, school.folder_name, {
        schoolCode: school.school_code,
        schoolName: school.name,
        affiliation: school.affiliation,
        subdistrict: school.subdistrict,
        district: school.district,
        province: school.province,
        adminName: adminRow?.full_name || 'ผู้ดูแลระบบโรงเรียน',
      });
      await writeAuditLog({
        actorId: ctx.user.id,
        actorUsername: ctx.user.username,
        actorRole: ctx.user.role,
        schoolId: id,
        action: 'RESET_SCHOOL_DB',
        details: `รีเซ็ตข้อมูลโรงเรียน ${school.name} ในฐานข้อมูล MySQL กลับเป็นค่าเริ่มต้น`,
      });
      return NextResponse.json({
        message: 'รีเซ็ตข้อมูลโรงเรียนกลับเป็นค่าเริ่มต้นเรียบร้อยแล้ว',
        inspection,
        folderStats: getSchoolFolderStats(school.folder_name),
      });
    }

    return NextResponse.json({ error: 'คำสั่งจัดการฐานข้อมูลไม่ถูกต้อง' }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
