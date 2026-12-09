import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { getSchoolDb } from '@/lib/db/school';
import { THAI_MONTHS } from '@/lib/pp56-calc';
import { handleApiError } from '@/lib/api-utils';

export async function GET(req: NextRequest) {
  try {
    const requestedSchoolId = req.nextUrl.searchParams.get('schoolId');
    const classroomId = req.nextUrl.searchParams.get('classroomId');
    const monthCode = req.nextUrl.searchParams.get('monthCode') || 'พค';

    const { school } = requireSchoolContext(
      await getAuthContext('school'),
      ['school_admin', 'academic', 'teacher'],
      requestedSchoolId
    );
    if (!classroomId) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId' }, { status: 400 });
    }

    const db = getSchoolDb(school.folder_name);
    const months = db
      .prepare(`SELECT * FROM attendance_months WHERE classroom_id = ?`)
      .all(classroomId) as Array<{ id: string; month_code: string; term: number; year_be: string; open_days: string }>;

    const monthRow = months.find((m) => m.month_code === monthCode);
    const openDays = monthRow ? (JSON.parse(monthRow.open_days || '[]') as number[]) : [];

    const records = db
      .prepare(`SELECT student_id, day_num, status FROM attendance_records WHERE classroom_id = ? AND month_code = ?`)
      .all(classroomId, monthCode) as Array<{ student_id: string; day_num: number; status: string }>;

    return NextResponse.json({
      months: THAI_MONTHS.map((m) => {
        const found = months.find((x) => x.month_code === m.code);
        return {
          ...m,
          year_be: found?.year_be || '2568',
          open_days: found ? (JSON.parse(found.open_days || '[]') as number[]) : [],
        };
      }),
      activeMonth: monthCode,
      openDays,
      records,
    });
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
    const monthCode = String(body?.monthCode || '');
    if (!classroomId || !monthCode) {
      return NextResponse.json({ error: 'กรุณาระบุ classroomId และ monthCode' }, { status: 400 });
    }

    const db = getSchoolDb(school.folder_name);

    db.exec('BEGIN');
    try {
      if (Array.isArray(body?.openDays)) {
        db.prepare(`UPDATE attendance_months SET open_days = ? WHERE classroom_id = ? AND month_code = ?`).run(
          JSON.stringify(body.openDays.map(Number).filter((d: number) => d >= 1 && d <= 31)),
          classroomId,
          monthCode
        );
      }

      if (Array.isArray(body?.records)) {
        const upsert = db.prepare(`
          INSERT INTO attendance_records (id, classroom_id, student_id, month_code, day_num, status)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(classroom_id, student_id, month_code, day_num)
          DO UPDATE SET status = excluded.status
        `);
        const del = db.prepare(`
          DELETE FROM attendance_records WHERE classroom_id = ? AND student_id = ? AND month_code = ? AND day_num = ?
        `);

        for (const r of body.records) {
          const st = String(r.status || '').trim();
          if (!st) {
            del.run(classroomId, String(r.student_id), monthCode, Number(r.day_num));
          } else if (['/', 'ป', 'ล', 'ข'].includes(st)) {
            upsert.run(crypto.randomUUID(), classroomId, String(r.student_id), monthCode, Number(r.day_num), st);
          }
        }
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
