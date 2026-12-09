import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { execSql, queryOne, queryRows } from '@/lib/db/mysql';
import { computeAgeYearsMonths } from '@/lib/pp56-calc';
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
    const classroom = await queryOne<{ school_open_date: string }>(
      `SELECT school_open_date FROM classrooms WHERE id = ? AND school_id = ?`,
      [classroomId, school.id]
    );
    const rows = await queryRows<Record<string, unknown>>(
      `SELECT * FROM students WHERE classroom_id = ? AND school_id = ? ORDER BY roll_no ASC, student_code ASC`,
      [classroomId, school.id]
    );

    const students = rows.map((r) => ({
      ...r,
      age: computeAgeYearsMonths(String(r.birth_date || ''), classroom?.school_open_date || ''),
    }));
    return NextResponse.json({ students });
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
    const classroomId = String(body?.classroomId || '');
    if (!classroomId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId' }, { status: 400 });
    }
    const maxRoll = await queryOne<{ m: number }>(
      `SELECT COALESCE(MAX(roll_no), 0) AS m FROM students WHERE classroom_id = ? AND school_id = ?`,
      [classroomId, school.id]
    );
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await execSql(
      `INSERT INTO students (
        id, school_id, classroom_id, roll_no, student_code, national_id, gender, prefix, first_name, last_name, birth_date,
        house_no, moo, road, subdistrict, district, province, postal_code,
        father_prefix, father_first_name, father_last_name,
        mother_prefix, mother_first_name, mother_last_name,
        guardian_prefix, guardian_first_name, guardian_last_name, guardian_relation, guardian_phone,
        enrollment_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        school.id,
        classroomId,
        Number(body?.roll_no || Number(maxRoll?.m ?? 0) + 1),
        String(body?.student_code || ''),
        String(body?.national_id || ''),
        body?.gender === 'ญ' ? 'ญ' : 'ช',
        String(body?.prefix || (body?.gender === 'ญ' ? 'เด็กหญิง' : 'เด็กชาย')),
        String(body?.first_name || ''),
        String(body?.last_name || ''),
        String(body?.birth_date || ''),
        String(body?.house_no || ''),
        String(body?.moo || ''),
        String(body?.road || '-'),
        String(body?.subdistrict || ''),
        String(body?.district || ''),
        String(body?.province || ''),
        String(body?.postal_code || ''),
        String(body?.father_prefix || 'นาย'),
        String(body?.father_first_name || ''),
        String(body?.father_last_name || ''),
        String(body?.mother_prefix || 'นาง'),
        String(body?.mother_first_name || ''),
        String(body?.mother_last_name || ''),
        String(body?.guardian_prefix || ''),
        String(body?.guardian_first_name || ''),
        String(body?.guardian_last_name || ''),
        String(body?.guardian_relation || 'มารดา'),
        String(body?.guardian_phone || ''),
        String(body?.enrollment_status || 'normal'),
        now,
        now,
      ]
    );

    const created = await queryOne(`SELECT * FROM students WHERE id = ? AND school_id = ?`, [id, school.id]);
    return NextResponse.json({ student: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      body?.schoolId
    );
    const id = String(body?.id || '');
    if (!id) {
      return NextResponse.json({ error: 'กรุณาระบุ id นักเรียน' }, { status: 400 });
    }
    const existing = await queryOne<Record<string, unknown>>(
      `SELECT * FROM students WHERE id = ? AND school_id = ?`,
      [id, school.id]
    );
    if (!existing) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลนักเรียน' }, { status: 404 });
    }

    const fields = [
      'roll_no', 'student_code', 'national_id', 'gender', 'prefix', 'first_name', 'last_name', 'birth_date',
      'house_no', 'moo', 'road', 'subdistrict', 'district', 'province', 'postal_code',
      'father_prefix', 'father_first_name', 'father_last_name',
      'mother_prefix', 'mother_first_name', 'mother_last_name',
      'guardian_prefix', 'guardian_first_name', 'guardian_last_name', 'guardian_relation', 'guardian_phone',
      'enrollment_status',
    ];
    const sets = fields.map((f) => `${f} = ?`).join(', ');
    const vals = fields.map((f) => {
      if (f === 'roll_no') return Number(body[f] ?? existing[f]);
      return body[f] !== undefined ? String(body[f]) : String(existing[f] ?? '');
    });
    await execSql(`UPDATE students SET ${sets}, updated_at = ? WHERE id = ? AND school_id = ?`, [
      ...vals,
      new Date().toISOString(),
      id,
      school.id,
    ]);

    const updated = await queryOne(`SELECT * FROM students WHERE id = ? AND school_id = ?`, [id, school.id]);
    return NextResponse.json({ student: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const id = req.nextUrl.searchParams.get('id');
    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );
    if (!id) {
      return NextResponse.json({ error: 'กรุณาระบุ id นักเรียน' }, { status: 400 });
    }
    await execSql(`DELETE FROM students WHERE id = ? AND school_id = ?`, [id, school.id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
