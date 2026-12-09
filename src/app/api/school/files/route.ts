import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { execSql, queryOne, queryRows } from '@/lib/db/mysql';
import { writeAuditLog } from '@/lib/db/system';
import {
  ALLOWED_CATEGORIES,
  ensureSchoolFolders,
  FileCategory,
  getSchoolFolderStats,
  resolveSafeSchoolFile,
} from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

export async function GET(req: NextRequest) {
  try {
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );

    const files = await queryRows(
      `SELECT id, school_id, category, filename, original_name, mime_type, size_bytes, uploaded_by, description, created_at
       FROM school_files WHERE school_id = ? ORDER BY created_at DESC`,
      [school.id]
    );
    const folderStats = getSchoolFolderStats(school.folder_name);

    return NextResponse.json({
      school: {
        id: school.id,
        name: school.name,
        school_code: school.school_code,
        folder_name: school.folder_name,
      },
      folderStats,
      files,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const requestedSchoolId = formData.get('schoolId')?.toString() || null;
    const { ctx, school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'กรุณาเลือกไฟล์ที่ต้องการอัปโหลด' }, { status: 400 });
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'ขนาดไฟล์ต้องมากกว่า 0 และไม่เกิน 10 MB' }, { status: 400 });
    }

    const categoryRaw = (formData.get('category')?.toString() || 'documents') as FileCategory;
    const category: FileCategory = ALLOWED_CATEGORIES.includes(categoryRaw) ? categoryRaw : 'documents';
    const description = formData.get('description')?.toString() || '';

    const ext = file.name.includes('.') ? '.' + file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') : '';
    const storedName = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}${ext}`;
    const buf = Buffer.from(await file.arrayBuffer());

    try {
      ensureSchoolFolders(school.folder_name);
      const targetPath = resolveSafeSchoolFile(school.folder_name, category, storedName);
      fs.writeFileSync(targetPath, buf);
    } catch {
      // Read-only serverless filesystem fallback relies on MySQL LONGBLOB
    }

    const fileId = crypto.randomUUID();
    const now = new Date().toISOString();
    await execSql(
      `INSERT INTO school_files (id, school_id, category, filename, original_name, mime_type, size_bytes, uploaded_by, description, file_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        fileId,
        school.id,
        category,
        storedName,
        file.name,
        file.type || 'application/octet-stream',
        buf.length,
        ctx.user.full_name,
        description,
        buf,
        now,
      ]
    );

    await writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: school.id,
      action: 'UPLOAD_SCHOOL_FILE',
      details: `อัปโหลดไฟล์ ${file.name} ไปยัง ${school.folder_name}/${category}/`,
    });

    const created = await queryOne(
      `SELECT id, school_id, category, filename, original_name, mime_type, size_bytes, uploaded_by, description, created_at
       FROM school_files WHERE id = ? AND school_id = ?`,
      [fileId, school.id]
    );
    return NextResponse.json(
      { file: created, folderStats: getSchoolFolderStats(school.folder_name) },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
