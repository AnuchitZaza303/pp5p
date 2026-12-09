import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSchoolDb } from '@/lib/db/school';
import { computeSubjectResult } from '@/lib/pp56-calc';
import { parseSubjectRow, StudentRow } from '@/lib/reports-service';
import { handleApiError } from '@/lib/api-utils';

export async function GET(req: NextRequest) {
  try {
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const classroomId = req.nextUrl.searchParams.get('classroomId');
    const subjectId = req.nextUrl.searchParams.get('subjectId');

    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );
    if (!classroomId || !subjectId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId และ subjectId' }, { status: 400 });
    }

    const db = getSchoolDb(school.folder_name);
    const subjRow = db
      .prepare(`SELECT * FROM subjects WHERE id = ? AND classroom_id = ?`)
      .get(subjectId, classroomId) as Record<string, unknown> | undefined;
    if (!subjRow) {
      return NextResponse.json({ error: 'ไม่พบรายวิชา' }, { status: 404 });
    }
    const subject = parseSubjectRow(subjRow);

    const students = db
      .prepare(`SELECT id, roll_no, student_code, prefix, first_name, last_name FROM students WHERE classroom_id = ? ORDER BY roll_no ASC`)
      .all(classroomId) as unknown as StudentRow[];

    const rawScores = db
      .prepare(`SELECT * FROM subject_scores WHERE subject_id = ? AND classroom_id = ?`)
      .all(subjectId, classroomId) as Array<{
      student_id: string;
      term1_unit_scores: string;
      term1_final_score: number | null;
      term2_unit_scores: string;
      term2_final_score: number | null;
      remedial_grade: string;
      special_status: string;
    }>;
    const scoreMap = new Map(rawScores.map((s) => [s.student_id, s]));

    const rows = students.map((st) => {
      const sc = scoreMap.get(st.id);
      const input = {
        term1_unit_scores: sc ? JSON.parse(sc.term1_unit_scores || '{}') : {},
        term1_final_score: sc?.term1_final_score ?? null,
        term2_unit_scores: sc ? JSON.parse(sc.term2_unit_scores || '{}') : {},
        term2_final_score: sc?.term2_final_score ?? null,
        remedial_grade: sc?.remedial_grade || '',
        special_status: sc?.special_status || '',
      };
      return {
        student: st,
        input,
        computed: computeSubjectResult(subject, input),
      };
    });

    return NextResponse.json({ subject, rows });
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
    const classroomId = String(body?.classroomId || '');
    const subjectId = String(body?.subjectId || '');
    const entries = Array.isArray(body?.entries) ? body.entries : [];

    if (!classroomId || !subjectId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId และ subjectId' }, { status: 400 });
    }

    const db = getSchoolDb(school.folder_name);
    db.exec('BEGIN');
    try {
      const upsert = db.prepare(`
        INSERT INTO subject_scores (
          id, classroom_id, subject_id, student_id,
          term1_unit_scores, term1_final_score,
          term2_unit_scores, term2_final_score,
          remedial_grade, special_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(subject_id, student_id)
        DO UPDATE SET
          term1_unit_scores = excluded.term1_unit_scores,
          term1_final_score = excluded.term1_final_score,
          term2_unit_scores = excluded.term2_unit_scores,
          term2_final_score = excluded.term2_final_score,
          remedial_grade = excluded.remedial_grade,
          special_status = excluded.special_status
      `);

      for (const e of entries) {
        upsert.run(
          crypto.randomUUID(),
          classroomId,
          subjectId,
          String(e.student_id),
          JSON.stringify(e.term1_unit_scores || {}),
          e.term1_final_score === null || e.term1_final_score === '' || e.term1_final_score === undefined
            ? null
            : Number(e.term1_final_score),
          JSON.stringify(e.term2_unit_scores || {}),
          e.term2_final_score === null || e.term2_final_score === '' || e.term2_final_score === undefined
            ? null
            : Number(e.term2_final_score),
          String(e.remedial_grade || ''),
          String(e.special_status || '')
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
