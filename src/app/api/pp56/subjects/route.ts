import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { execSql, queryOne, queryRows } from '@/lib/db/mysql';
import { defaultUnits } from '@/lib/db/school';
import { parseSubjectRow } from '@/lib/reports-service';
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
    const rows = await queryRows<Record<string, unknown>>(
      `SELECT * FROM subjects WHERE classroom_id = ? AND school_id = ? ORDER BY sort_order ASC`,
      [classroomId, school.id]
    );
    return NextResponse.json({ subjects: rows.map(parseSubjectRow) });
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
    const maxSort = await queryOne<{ m: number }>(
      `SELECT COALESCE(MAX(sort_order), 0) AS m FROM subjects WHERE classroom_id = ? AND school_id = ?`,
      [classroomId, school.id]
    );

    const hours = Number(body?.hours_per_year || 40);
    const credits = body?.credits !== undefined ? Number(body.credits) : hours / 40;
    const ratioFormative = Number(body?.ratio_formative ?? 70);
    const ratioFinal = Number(body?.ratio_final ?? 100 - ratioFormative);
    const id = crypto.randomUUID();

    await execSql(
      `INSERT INTO subjects (
        id, school_id, classroom_id, sort_order, subject_code, subject_name, learning_area,
        hours_per_year, subject_type, credits, ratio_formative, ratio_final,
        teacher_name, term1_units, term2_units
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        school.id,
        classroomId,
        Number(body?.sort_order ?? Number(maxSort?.m ?? 0) + 1),
        String(body?.subject_code || ''),
        String(body?.subject_name || ''),
        String(body?.learning_area || 'สังคมศึกษา ศาสนาและวัฒนธรรม'),
        hours,
        body?.subject_type === 'เพิ่มเติม' ? 'เพิ่มเติม' : 'พื้นฐาน',
        credits,
        ratioFormative,
        ratioFinal,
        String(body?.teacher_name || ''),
        JSON.stringify(Array.isArray(body?.term1_units) ? body.term1_units : defaultUnits('t1', 5)),
        JSON.stringify(Array.isArray(body?.term2_units) ? body.term2_units : defaultUnits('t2', 5)),
      ]
    );

    const created = (await queryOne<Record<string, unknown>>(
      `SELECT * FROM subjects WHERE id = ? AND school_id = ?`,
      [id, school.id]
    ))!;
    return NextResponse.json({ subject: parseSubjectRow(created) }, { status: 201 });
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
      return NextResponse.json({ error: 'กรุณาระบุ id วิชา' }, { status: 400 });
    }
    const existing = await queryOne<Record<string, unknown>>(
      `SELECT * FROM subjects WHERE id = ? AND school_id = ?`,
      [id, school.id]
    );
    if (!existing) {
      return NextResponse.json({ error: 'ไม่พบรายวิชา' }, { status: 404 });
    }

    const hours = body?.hours_per_year !== undefined ? Number(body.hours_per_year) : Number(existing.hours_per_year);
    const credits = body?.credits !== undefined ? Number(body.credits) : hours / 40;
    const ratioFormative =
      body?.ratio_formative !== undefined ? Number(body.ratio_formative) : Number(existing.ratio_formative);
    const ratioFinal =
      body?.ratio_final !== undefined ? Number(body.ratio_final) : 100 - ratioFormative;

    await execSql(
      `UPDATE subjects SET
        sort_order = ?, subject_code = ?, subject_name = ?, learning_area = ?,
        hours_per_year = ?, subject_type = ?, credits = ?,
        ratio_formative = ?, ratio_final = ?, teacher_name = ?,
        term1_units = ?, term2_units = ?
       WHERE id = ? AND school_id = ?`,
      [
        Number(body?.sort_order ?? existing.sort_order),
        String(body?.subject_code ?? existing.subject_code),
        String(body?.subject_name ?? existing.subject_name),
        String(body?.learning_area ?? existing.learning_area),
        hours,
        body?.subject_type ? (body.subject_type === 'เพิ่มเติม' ? 'เพิ่มเติม' : 'พื้นฐาน') : String(existing.subject_type),
        credits,
        ratioFormative,
        ratioFinal,
        String(body?.teacher_name ?? existing.teacher_name),
        body?.term1_units ? JSON.stringify(body.term1_units) : String(existing.term1_units),
        body?.term2_units ? JSON.stringify(body.term2_units) : String(existing.term2_units),
        id,
        school.id,
      ]
    );

    const updated = (await queryOne<Record<string, unknown>>(
      `SELECT * FROM subjects WHERE id = ? AND school_id = ?`,
      [id, school.id]
    ))!;
    return NextResponse.json({ subject: parseSubjectRow(updated) });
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
      return NextResponse.json({ error: 'กรุณาระบุ id วิชา' }, { status: 400 });
    }
    await execSql(`DELETE FROM subjects WHERE id = ? AND school_id = ?`, [id, school.id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
