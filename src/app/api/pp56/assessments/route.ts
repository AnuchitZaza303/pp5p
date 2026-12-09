import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSchoolDb } from '@/lib/db/school';
import {
  computeActivitySummary,
  computeCharacteristicAssessment,
  computeReadingAssessment,
} from '@/lib/pp56-calc';
import { StudentRow } from '@/lib/reports-service';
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
    const students = db
      .prepare(`SELECT id, roll_no, student_code, prefix, first_name, last_name FROM students WHERE classroom_id = ? ORDER BY roll_no ASC`)
      .all(classroomId) as unknown as StudentRow[];

    const readRows = db
      .prepare(`SELECT * FROM reading_assessments WHERE classroom_id = ?`)
      .all(classroomId) as Array<Record<string, unknown>>;
    const readMap = new Map(readRows.map((r) => [String(r.student_id), r]));

    const charRows = db
      .prepare(`SELECT * FROM characteristic_assessments WHERE classroom_id = ?`)
      .all(classroomId) as Array<{ student_id: string; scores: string }>;
    const charMap = new Map(charRows.map((r) => [r.student_id, JSON.parse(r.scores || '{}')]));

    const actRows = db
      .prepare(`SELECT * FROM activity_assessments WHERE classroom_id = ?`)
      .all(classroomId) as Array<Record<string, string>>;
    const actMap = new Map(actRows.map((r) => [r.student_id, r]));

    const reading = students.map((st) => {
      const raw = readMap.get(st.id);
      const data = {
        q1: raw?.q1 !== undefined && raw?.q1 !== null ? Number(raw.q1) : null,
        q2: raw?.q2 !== undefined && raw?.q2 !== null ? Number(raw.q2) : null,
        q3: raw?.q3 !== undefined && raw?.q3 !== null ? Number(raw.q3) : null,
        q4: raw?.q4 !== undefined && raw?.q4 !== null ? Number(raw.q4) : null,
        q5: raw?.q5 !== undefined && raw?.q5 !== null ? Number(raw.q5) : null,
        note: String(raw?.note || ''),
      };
      return {
        student: st,
        data,
        computed: computeReadingAssessment(data),
      };
    });

    const characteristics = students.map((st) => {
      const scores = charMap.get(st.id) || {};
      return {
        student: st,
        scores,
        computed: computeCharacteristicAssessment(scores),
      };
    });

    const activities = students.map((st) => {
      const raw = actMap.get(st.id);
      const data = {
        guidance: raw?.guidance || 'ผ่าน',
        scout: raw?.scout || 'ผ่าน',
        club: raw?.club || 'ผ่าน',
        club_name: raw?.club_name || '',
        social_service: raw?.social_service || 'ผ่าน',
      };
      return {
        student: st,
        data,
        overall: computeActivitySummary(data),
      };
    });

    return NextResponse.json({ reading, characteristics, activities });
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
    const type = String(body?.type || '');
    const entries = Array.isArray(body?.entries) ? body.entries : [];
    if (!classroomId || !type) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId และ type' }, { status: 400 });
    }

    const db = getSchoolDb(school.folder_name);
    db.exec('BEGIN');
    try {
      if (type === 'reading') {
        const stmt = db.prepare(`
          INSERT INTO reading_assessments (id, classroom_id, student_id, q1, q2, q3, q4, q5, note)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(classroom_id, student_id)
          DO UPDATE SET q1 = excluded.q1, q2 = excluded.q2, q3 = excluded.q3, q4 = excluded.q4, q5 = excluded.q5, note = excluded.note
        `);
        for (const e of entries) {
          const toVal = (v: unknown) => (v === null || v === '' || v === undefined ? null : Number(v));
          stmt.run(
            crypto.randomUUID(),
            classroomId,
            String(e.student_id),
            toVal(e.q1),
            toVal(e.q2),
            toVal(e.q3),
            toVal(e.q4),
            toVal(e.q5),
            String(e.note || '')
          );
        }
      } else if (type === 'characteristics') {
        const stmt = db.prepare(`
          INSERT INTO characteristic_assessments (id, classroom_id, student_id, scores)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(classroom_id, student_id)
          DO UPDATE SET scores = excluded.scores
        `);
        for (const e of entries) {
          stmt.run(crypto.randomUUID(), classroomId, String(e.student_id), JSON.stringify(e.scores || {}));
        }
      } else if (type === 'activities') {
        const stmt = db.prepare(`
          INSERT INTO activity_assessments (id, classroom_id, student_id, guidance, scout, club, club_name, social_service)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(classroom_id, student_id)
          DO UPDATE SET guidance = excluded.guidance, scout = excluded.scout, club = excluded.club, club_name = excluded.club_name, social_service = excluded.social_service
        `);
        for (const e of entries) {
          stmt.run(
            crypto.randomUUID(),
            classroomId,
            String(e.student_id),
            e.guidance === 'ไม่ผ่าน' ? 'ไม่ผ่าน' : 'ผ่าน',
            e.scout === 'ไม่ผ่าน' ? 'ไม่ผ่าน' : 'ผ่าน',
            e.club === 'ไม่ผ่าน' ? 'ไม่ผ่าน' : 'ผ่าน',
            String(e.club_name || ''),
            e.social_service === 'ไม่ผ่าน' ? 'ไม่ผ่าน' : 'ผ่าน'
          );
        }
      } else {
        throw new Error('ประเภทการประเมินไม่ถูกต้อง');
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
