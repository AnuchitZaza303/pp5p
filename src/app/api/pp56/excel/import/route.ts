import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSchoolDb } from '@/lib/db/school';
import { writeAuditLog } from '@/lib/db/system';
import { importExcelIntoClassroom } from '@/lib/excel-service';
import { ensureSchoolFolders, resolveSafeSchoolFile } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const requestedSchoolId = formData.get('schoolId')?.toString() || null;
    const classroomId = formData.get('classroomId')?.toString() || '';
    const { ctx, school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );
    if (!classroomId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId' }, { status: 400 });
    }
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'กรุณาเลือกไฟล์ .xlsx ที่ต้องการนำเข้า' }, { status: 400 });
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'ขนาดไฟล์ Excel ต้องไม่เกิน 10 MB' }, { status: 400 });
    }

    ensureSchoolFolders(school.folder_name);
    const storedName = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}.xlsx`;
    const filePath = resolveSafeSchoolFile(school.folder_name, 'uploads', storedName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    const db = getSchoolDb(school.folder_name);
    const fileId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO school_files (id, category, filename, original_name, mime_type, size_bytes, uploaded_by, description, created_at)
      VALUES (?, 'uploads', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      fileId,
      storedName,
      file.name,
      file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer.length,
      ctx.user.full_name,
      'นำเข้าข้อมูลจากไฟล์ Excel ปพ.5-6',
      new Date().toISOString()
    );

    const imported = await importExcelIntoClassroom({
      db,
      classroomId,
      buffer,
    });

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: school.id,
      action: 'IMPORT_EXCEL_PP56',
      details: `นำเข้าไฟล์ ${file.name} (นักเรียนใหม่ ${imported.importedStudents} คน, วิชาใหม่ ${imported.importedSubjects} วิชา)`,
    });

    return NextResponse.json({
      ok: true,
      fileId,
      ...imported,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
