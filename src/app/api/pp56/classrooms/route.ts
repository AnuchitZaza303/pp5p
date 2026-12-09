import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSchoolDb, initClassroomDefaults } from '@/lib/db/school';
import { handleApiError } from '@/lib/api-utils';

export async function GET(req: NextRequest) {
  try {
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );
    const db = getSchoolDb(school.folder_name);
    const profile = db.prepare(`SELECT * FROM school_profile WHERE id = 1`).get();
    const classrooms = db.prepare(`SELECT * FROM classrooms ORDER BY academic_year DESC, grade_level ASC, room_name ASC`).all();
    return NextResponse.json({ school, profile, classrooms });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      body?.schoolId
    );
    const db = getSchoolDb(school.folder_name);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const academic_year = String(body?.academic_year || '2568').trim();
    const grade_level = String(body?.grade_level || 'ประถมศึกษาปีที่ 6').trim();
    const room_name = String(body?.room_name || '1').trim();
    const school_open_date = String(body?.school_open_date || '2025-05-16').trim();

    db.prepare(`
      INSERT INTO classrooms (
        id, academic_year, grade_level, room_name, school_open_date,
        approval_day, approval_month, approval_year,
        head_academic_name, head_academic_position,
        deputy_director_name, deputy_director_position,
        director_name, director_position, director_acting_note,
        homeroom_teacher_1_name, homeroom_teacher_1_pos,
        homeroom_teacher_2_name, homeroom_teacher_2_pos,
        club_default_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      academic_year,
      grade_level,
      room_name,
      school_open_date,
      String(body?.approval_day || '31'),
      String(body?.approval_month || 'มีนาคม'),
      String(body?.approval_year || String(Number(academic_year) + 1 || '2569')),
      String(body?.head_academic_name || ''),
      String(body?.head_academic_position || 'หัวหน้างานวิชาการ'),
      String(body?.deputy_director_name || ''),
      String(body?.deputy_director_position || 'รองผู้อำนวยการ'),
      String(body?.director_name || ''),
      String(body?.director_position || 'ผู้อำนวยการโรงเรียน'),
      String(body?.director_acting_note || ''),
      String(body?.homeroom_teacher_1_name || ''),
      String(body?.homeroom_teacher_1_pos || 'ครู'),
      String(body?.homeroom_teacher_2_name || ''),
      String(body?.homeroom_teacher_2_pos || ''),
      String(body?.club_default_name || '( ชุมนุม )'),
      now,
      now
    );

    initClassroomDefaults(db, id, academic_year);
    const created = db.prepare(`SELECT * FROM classrooms WHERE id = ?`).get(id);
    return NextResponse.json({ classroom: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      body?.schoolId
    );
    const classroomId = String(body?.id || '');
    if (!classroomId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroom id' }, { status: 400 });
    }
    const db = getSchoolDb(school.folder_name);
    const existing = db.prepare(`SELECT * FROM classrooms WHERE id = ?`).get(classroomId) as
      | Record<string, string>
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'ไม่พบห้องเรียน' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const fields = [
      'academic_year',
      'grade_level',
      'room_name',
      'school_open_date',
      'approval_day',
      'approval_month',
      'approval_year',
      'head_academic_name',
      'head_academic_position',
      'deputy_director_name',
      'deputy_director_position',
      'director_name',
      'director_position',
      'director_acting_note',
      'homeroom_teacher_1_name',
      'homeroom_teacher_1_pos',
      'homeroom_teacher_2_name',
      'homeroom_teacher_2_pos',
      'club_default_name',
    ];
    const updates = fields.map((f) => `${f} = ?`).join(', ');
    const values = fields.map((f) => (body[f] !== undefined ? String(body[f]) : String(existing[f] ?? '')));
    db.prepare(`UPDATE classrooms SET ${updates}, updated_at = ? WHERE id = ?`).run(...values, now, classroomId);

    if (body?.profile) {
      const p = body.profile;
      db.prepare(`
        UPDATE school_profile SET school_name = ?, affiliation = ?, subdistrict = ?, district = ?, province = ?, updated_at = ? WHERE id = 1
      `).run(
        String(p.school_name ?? ''),
        String(p.affiliation ?? ''),
        String(p.subdistrict ?? ''),
        String(p.district ?? ''),
        String(p.province ?? ''),
        now
      );
    }

    const updated = db.prepare(`SELECT * FROM classrooms WHERE id = ?`).get(classroomId);
    const profile = db.prepare(`SELECT * FROM school_profile WHERE id = 1`).get();
    return NextResponse.json({ classroom: updated, profile });
  } catch (err) {
    return handleApiError(err);
  }
}
