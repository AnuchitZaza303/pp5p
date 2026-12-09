import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSchoolDb } from '@/lib/db/school';
import { FileCategory, resolveSafeSchoolFile } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

interface SchoolFileRow {
  id: string;
  category: FileCategory;
  filename: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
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

    const db = getSchoolDb(school.folder_name);
    const fileRow = db.prepare(`SELECT * FROM school_files WHERE id = ?`).get(id) as unknown as
      | SchoolFileRow
      | undefined;

    if (!fileRow) {
      return NextResponse.json({ error: 'ไม่พบไฟล์ในโฟลเดอร์ของโรงเรียน' }, { status: 404 });
    }

    const filePath = resolveSafeSchoolFile(school.folder_name, fileRow.category, fileRow.filename);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'ไฟล์สูญหายจากโฟลเดอร์โรงเรียน' }, { status: 404 });
    }

    const buffer = fs.readFileSync(filePath);
    return new NextResponse(buffer, {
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

    const db = getSchoolDb(school.folder_name);
    const fileRow = db.prepare(`SELECT * FROM school_files WHERE id = ?`).get(id) as unknown as
      | SchoolFileRow
      | undefined;

    if (!fileRow) {
      return NextResponse.json({ error: 'ไม่พบไฟล์ในโฟลเดอร์ของโรงเรียน' }, { status: 404 });
    }

    const filePath = resolveSafeSchoolFile(school.folder_name, fileRow.category, fileRow.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    db.prepare(`DELETE FROM school_files WHERE id = ?`).run(id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
