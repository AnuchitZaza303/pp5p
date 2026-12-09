import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { execSql, queryOne } from '@/lib/db/mysql';
import { FileCategory, resolveSafeSchoolFile } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

interface SchoolFileRow {
  id: string;
  school_id: string;
  category: FileCategory;
  filename: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  file_data: Buffer | null;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );

    const fileRow = await queryOne<SchoolFileRow>(
      `SELECT id, school_id, category, filename, original_name, mime_type, size_bytes, file_data
       FROM school_files WHERE id = ? AND school_id = ?`,
      [id, school.id]
    );

    if (!fileRow) {
      return NextResponse.json({ error: 'ไม่พบไฟล์ในโฟลเดอร์ของโรงเรียน' }, { status: 404 });
    }

    let buffer: Buffer | null =
      fileRow.file_data && Buffer.isBuffer(fileRow.file_data) && fileRow.file_data.length > 0
        ? fileRow.file_data
        : null;

    if (!buffer) {
      try {
        const filePath = resolveSafeSchoolFile(school.folder_name, fileRow.category, fileRow.filename);
        if (fs.existsSync(filePath)) {
          buffer = fs.readFileSync(filePath);
        }
      } catch {
        // ignore disk fallback errors
      }
    }

    if (!buffer) {
      return NextResponse.json({ error: 'ไฟล์สูญหายจากฐานข้อมูลและโฟลเดอร์โรงเรียน' }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': fileRow.mime_type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileRow.original_name)}`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );

    const fileRow = await queryOne<Omit<SchoolFileRow, 'file_data'>>(
      `SELECT id, school_id, category, filename, original_name, mime_type, size_bytes
       FROM school_files WHERE id = ? AND school_id = ?`,
      [id, school.id]
    );

    if (!fileRow) {
      return NextResponse.json({ error: 'ไม่พบไฟล์ในโฟลเดอร์ของโรงเรียน' }, { status: 404 });
    }

    try {
      const filePath = resolveSafeSchoolFile(school.folder_name, fileRow.category, fileRow.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // ignore disk cleanup failures
    }
    await execSql(`DELETE FROM school_files WHERE id = ? AND school_id = ?`, [id, school.id]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
