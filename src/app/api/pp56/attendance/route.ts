import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getAuthContext, requireSchoolContext } from '@/lib/auth';
import { queryRows, withMysqlTx } from '@/lib/db/mysql';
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

    const months = await queryRows<{
      id: string;
      month_code: string;
      term: number;
      year_be: string;
      open_days: string;
    }>(
      `SELECT id, month_code, term, year_be, open_days FROM attendance_months WHERE classroom_id = ? AND school_id = ?`,
      [classroomId, school.id]
    );

    const monthRow = months.find((m) => m.month_code === monthCode);
    const openDays = monthRow ? (JSON.parse(monthRow.open_days || '[]') as number[]) : [];

    const records = await queryRows<{ student_id: string; day_num: number; status: string }>(
      `SELECT student_id, day_num, status FROM attendance_records WHERE classroom_id = ? AND school_id = ? AND month_code = ?`,
      [classroomId, school.id, monthCode]
    );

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

    await withMysqlTx(async (conn) => {
      if (Array.isArray(body?.openDays)) {
        await conn.execute(
          `UPDATE attendance_months SET open_days = ? WHERE classroom_id = ? AND school_id = ? AND month_code = ?`,
          [
            JSON.stringify(body.openDays.map(Number).filter((d: number) => d >= 1 && d <= 31)),
            classroomId,
            school.id,
            monthCode,
          ]
        );
      }

      if (Array.isArray(body?.records)) {
        for (const r of body.records) {
          const st = String(r.status || '').trim();
          if (!st) {
            await conn.execute(
              `DELETE FROM attendance_records WHERE classroom_id = ? AND school_id = ? AND student_id = ? AND month_code = ? AND day_num = ?`,
              [classroomId, school.id, String(r.student_id), monthCode, Number(r.day_num)]
            );
          } else if (['/', 'ป', 'ล', 'ข'].includes(st)) {
            await conn.execute(
              `INSERT INTO attendance_records (id, school_id, classroom_id, student_id, month_code, day_num, status)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE status = VALUES(status)`,
              [crypto.randomUUID(), school.id, classroomId, String(r.student_id), monthCode, Number(r.day_num), st]
            );
          }
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
