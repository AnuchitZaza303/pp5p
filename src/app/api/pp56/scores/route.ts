import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { queryOne, queryRows, withMysqlTx } from '@/lib/db/mysql';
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

    const subjRow = await queryOne<Record<string, unknown>>(
      `SELECT * FROM subjects WHERE id = ? AND classroom_id = ? AND school_id = ?`,
      [subjectId, classroomId, school.id]
    );
    if (!subjRow) {
      return NextResponse.json({ error: 'ไม่พบรายวิชา' }, { status: 404 });
    }
    const subject = parseSubjectRow(subjRow);

    const students = await queryRows<StudentRow>(
      `SELECT id, roll_no, student_code, prefix, first_name, last_name FROM students WHERE classroom_id = ? AND school_id = ? ORDER BY roll_no ASC`,
      [classroomId, school.id]
    );

    const rawScores = await queryRows<{
      student_id: string;
      term1_unit_scores: string;
      term1_final_score: number | null;
      term2_unit_scores: string;
      term2_final_score: number | null;
      remedial_grade: string;
      special_status: string;
    }>(
      `SELECT * FROM subject_scores WHERE subject_id = ? AND classroom_id = ? AND school_id = ?`,
      [subjectId, classroomId, school.id]
    );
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

    await withMysqlTx(async (conn) => {
      for (const e of entries) {
        await conn.execute(
          `INSERT INTO subject_scores (
            id, school_id, classroom_id, subject_id, student_id,
            term1_unit_scores, term1_final_score,
            term2_unit_scores, term2_final_score,
            remedial_grade, special_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            term1_unit_scores = VALUES(term1_unit_scores),
            term1_final_score = VALUES(term1_final_score),
            term2_unit_scores = VALUES(term2_unit_scores),
            term2_final_score = VALUES(term2_final_score),
            remedial_grade = VALUES(remedial_grade),
            special_status = VALUES(special_status)`,
          [
            crypto.randomUUID(),
            school.id,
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
            String(e.special_status || ''),
          ]
        );
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
