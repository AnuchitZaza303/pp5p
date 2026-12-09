import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import {
  deleteSchoolAndFolder,
  ensureSchoolSlugSchema,
  getSystemDb,
  normalizeAndValidateSchoolSlug,
  renameSchoolFolderAndDb,
  SchoolRecord,
  writeAuditLog,
} from '@/lib/db/system';
import { getSchoolDb } from '@/lib/db/school';
import { getSchoolFolderStats } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id } = await context.params;
    const body = await req.json();
    const db = getSystemDb();
    ensureSchoolSlugSchema(db);

    let existing = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(id) as unknown as
      | SchoolRecord
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโรงเรียน' }, { status: 404 });
    }

    let folderRenamedFrom: string | null = null;
    if (body?.folder_name !== undefined) {
      try {
        const renamed = renameSchoolFolderAndDb(
          id,
          String(body.folder_name),
          Boolean(body?.syncSlug)
        );
        existing = renamed.school;
        if (renamed.oldFolderName !== renamed.school.folder_name) {
          folderRenamedFrom = renamed.oldFolderName;
        }
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'เปลี่ยนชื่อโฟลเดอร์ไม่สำเร็จ' },
          { status: 400 }
        );
      }
    }

    const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
    const affiliation =
      body?.affiliation !== undefined ? String(body.affiliation).trim() : existing.affiliation;
    const subdistrict =
      body?.subdistrict !== undefined ? String(body.subdistrict).trim() : existing.subdistrict;
    const district = body?.district !== undefined ? String(body.district).trim() : existing.district;
    const province = body?.province !== undefined ? String(body.province).trim() : existing.province;
    const status =
      body?.status === 'active' || body?.status === 'suspended' ? body.status : existing.status;

    let slug = existing.slug || existing.folder_name.toLowerCase();
    if (body?.slug !== undefined) {
      try {
        slug = normalizeAndValidateSchoolSlug(db, String(body.slug), existing.folder_name, id);
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'รูปแบบลิงก์ไม่ถูกต้อง' },
          { status: 400 }
        );
      }
    }

    const now = new Date().toISOString();

    db.prepare(`
      UPDATE schools
      SET name = ?, slug = ?, affiliation = ?, subdistrict = ?, district = ?, province = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(name, slug, affiliation, subdistrict, district, province, status, now, id);

    // Sync profile inside school's isolated DB
    const sDb = getSchoolDb(existing.folder_name);
    sDb
      .prepare(
        `UPDATE school_profile SET school_name = ?, affiliation = ?, subdistrict = ?, district = ?, province = ?, updated_at = ? WHERE id = 1`
      )
      .run(name, affiliation, subdistrict, district, province, now);

    const updated = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(id) as unknown as SchoolRecord;

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: id,
      action: folderRenamedFrom ? 'RENAME_SCHOOL_FOLDER' : 'UPDATE_SCHOOL',
      details: folderRenamedFrom
        ? `เปลี่ยนชื่อโฟลเดอร์โรงเรียน ${updated.name} จาก ${folderRenamedFrom} เป็น ${updated.folder_name}`
        : `แก้ไขข้อมูลโรงเรียน ${updated.name} (สถานะ: ${updated.status})`,
    });

    return NextResponse.json({
      school: {
        ...updated,
        folderStats: getSchoolFolderStats(updated.folder_name),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const { id } = await context.params;
    const deleted = deleteSchoolAndFolder(id);

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: null,
      action: 'DELETE_SCHOOL',
      details: `ลบโรงเรียน ${deleted.name} (${deleted.school_code}) และลบโฟลเดอร์ ${deleted.folder_name} อัตโนมัติ`,
    });

    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return handleApiError(err);
  }
}
