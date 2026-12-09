import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSchoolDb } from '@/lib/db/school';
import { writeAuditLog } from '@/lib/db/system';
import { exportClassroomToExcel } from '@/lib/excel-service';
import { handleApiError } from '@/lib/api-utils';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { ctx, school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      body?.schoolId
    );
    const classroomId = String(body?.classroomId || '');
    if (!classroomId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId' }, { status: 400 });
    }
    const db = getSchoolDb(school.folder_name);
    const result = await exportClassroomToExcel({
      db,
      folderName: school.folder_name,
      classroomId,
      actorName: ctx.user.full_name,
    });

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      schoolId: school.id,
      action: 'EXPORT_EXCEL_PP56',
      details: `สร้างไฟล์ ${result.originalName} ในโฟลเดอร์ ${school.folder_name}/exports/`,
    });

    return NextResponse.json({
      fileId: result.fileId,
      originalName: result.originalName,
      sizeBytes: result.sizeBytes,
      downloadUrl: `/api/school/files/${result.fileId}?schoolId=${encodeURIComponent(school.id)}`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
