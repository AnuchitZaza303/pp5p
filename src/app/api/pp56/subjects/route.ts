import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { defaultUnits, getSchoolDb } from '@/lib/db/school';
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
    const db = getSchoolDb(school.folder_name);
    const rows = db
      .prepare(`SELECT * FROM subjects WHERE classroom_id = ? ORDER BY sort_order ASC`)
      .all(classroomId) as Record<string, unknown>[];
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
    const db = getSchoolDb(school.folder_name);
    const maxSort = db
      .prepare(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM subjects WHERE classroom_id = ?`)
      .get(classroomId) as { m: number };

    const hours = Number(body?.hours_per_year || 40);
    const credits = body?.credits !== undefined ? Number(body.credits) : hours / 40;
    const ratioFormative = Number(body?.ratio_formative ?? 70);
    const ratioFinal = Number(body?.ratio_final ?? 100 - ratioFormative);
    const id = crypto.randomUUID();

    db.prepare(`
      INSERT INTO subjects (
        id, classroom_id, sort_order, subject_code, subject_name, learning_area,
        hours_per_year, subject_type, credits, ratio_formative, ratio_final,
        teacher_name, term1_units, term2_units
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      classroomId,
      Number(body?.sort_order ?? maxSort.m + 1),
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
      JSON.stringify(Array.isArray(body?.term2_units) ? body.term2_units : defaultUnits('t2', 5))
    );

    const created = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(id) as Record<string, unknown>;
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
    const db = getSchoolDb(school.folder_name);
    const existing = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'ไม่พบรายวิชา' }, { status: 404 });
    }

    const hours = body?.hours_per_year !== undefined ? Number(body.hours_per_year) : Number(existing.hours_per_year);
    const credits = body?.credits !== undefined ? Number(body.credits) : hours / 40;
    const ratioFormative =
      body?.ratio_formative !== undefined ? Number(body.ratio_formative) : Number(existing.ratio_formative);
    const ratioFinal =
      body?.ratio_final !== undefined ? Number(body.ratio_final) : 100 - ratioFormative;

    db.prepare(`
      UPDATE subjects SET
        sort_order = ?, subject_code = ?, subject_name = ?, learning_area = ?,
        hours_per_year = ?, subject_type = ?, credits = ?,
        ratio_formative = ?, ratio_final = ?, teacher_name = ?,
        term1_units = ?, term2_units = ?
      WHERE id = ?
    `).run(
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
      id
    );

    const updated = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(id) as Record<string, unknown>;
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
    const db = getSchoolDb(school.folder_name);
    db.prepare(`DELETE FROM subjects WHERE id = ?`).run(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
