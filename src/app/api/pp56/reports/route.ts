import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { buildClassroomReports } from '@/lib/reports-service';
import { handleApiError } from '@/lib/api-utils';

export async function GET(req: NextRequest) {
  try {
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const classroomId = req.nextUrl.searchParams.get('classroomId');
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );
    if (!classroomId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId' }, { status: 400 });
    }
    const reports = await buildClassroomReports(school.id, classroomId);
    return NextResponse.json(reports);
  } catch (err) {
    return handleApiError(err);
  }
}
