import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import { getSystemDb, SchoolRecord, writeAuditLog } from '@/lib/db/system';
import {
  createSchoolDbSnapshotBuffer,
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
    const db = getSystemDb();

    const school = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(id) as unknown as
      | SchoolRecord
      | undefined;
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    const download = req.nextUrl.searchParams.get('download') === '1';
    if (download) {
      const buffer = createSchoolDbSnapshotBuffer(school.folder_name);
      const safeCode = school.school_code.replace(/[^a-zA-Z0-9_-]/g, '') || 'school';
      writeAuditLog({
        actorId: ctx.user.id,
        actorUsername: ctx.user.username,
        actorRole: ctx.user.role,
        schoolId: id,
        action: 'BACKUP_SCHOOL_DB',
        details: `สำรองไฟล์ฐานข้อมูล school.db ของโรงเรียน ${school.name}`,
      });
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/x-sqlite3',
          'Content-Disposition': `attachment; filename="school_${safeCode}_backup.db"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const inspection = inspectSchoolDatabase(school.folder_name);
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
    const db = getSystemDb();

    const school = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(id) as unknown as
      | SchoolRecord
      | undefined;
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    if (action === 'vacuum') {
      const inspection = optimizeSchoolDatabase(school.folder_name);
      writeAuditLog({
        actorId: ctx.user.id,
        actorUsername: ctx.user.username,
        actorRole: ctx.user.role,
        schoolId: id,
        action: 'OPTIMIZE_SCHOOL_DB',
        details: `บีบอัดและปรับแต่งฐานข้อมูล (VACUUM) ของโรงเรียน ${school.name}`,
      });
      return NextResponse.json({
        message: 'บีบอัดและปรับแต่งฐานข้อมูลเรียบร้อยแล้ว',
        inspection,
        folderStats: getSchoolFolderStats(school.folder_name),
      });
    }

    if (action === 'repair_folders') {
      const repaired = repairSchoolFolders(school.folder_name);
      const inspection = inspectSchoolDatabase(school.folder_name);
      writeAuditLog({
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
      const adminRow = db
        .prepare(
          `SELECT full_name FROM users WHERE school_id = ? AND role = 'school_admin' ORDER BY created_at ASC LIMIT 1`
        )
        .get(id) as { full_name?: string } | undefined;

      const inspection = resetSchoolDatabase(school.folder_name, {
        schoolCode: school.school_code,
        schoolName: school.name,
        affiliation: school.affiliation,
        subdistrict: school.subdistrict,
        district: school.district,
        province: school.province,
        adminName: adminRow?.full_name || 'ผู้ดูแลระบบโรงเรียน',
      });
      writeAuditLog({
        actorId: ctx.user.id,
        actorUsername: ctx.user.username,
        actorRole: ctx.user.role,
        schoolId: id,
        action: 'RESET_SCHOOL_DB',
        details: `รีเซ็ตฐานข้อมูล school.db ของโรงเรียน ${school.name} กลับเป็นค่าเริ่มต้น`,
      });
      return NextResponse.json({
        message: 'รีเซ็ตฐานข้อมูลโรงเรียนกลับเป็นค่าเริ่มต้นเรียบร้อยแล้ว',
        inspection,
        folderStats: getSchoolFolderStats(school.folder_name),
      });
    }

    return NextResponse.json({ error: 'คำสั่งจัดการฐานข้อมูลไม่ถูกต้อง' }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
