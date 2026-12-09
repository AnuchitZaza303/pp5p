'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { THAI_MONTHS } from '@/lib/pp56-calc';

interface StudentBasic {
  id: string;
  roll_no: number;
  prefix: string;
  first_name: string;
  last_name: string;
}

interface MonthMeta {
  code: string;
  name: string;
  term: number;
  monthIndex: number;
  daysInMonth: number;
  year_be: string;
  open_days: number[];
}

interface ReportSummaryRow {
  student: StudentBasic;
  fullName: string;
  attendance: {
    byMonth: Record<string, { present: number; sick: number; leave: number; absent: number }>;
    term1Present: number;
    term2Present: number;
    totalPresent: number;
    totalSick: number;
    totalLeave: number;
    totalAbsent: number;
    percent: number | null;
    passed: boolean | null;
  };
}

interface Props {
  schoolId: string;
  classroomId: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

const CYCLE_ORDER = ['/', 'ป', 'ล', 'ข', ''] as const;

export default function AttendanceTab({ schoolId, classroomId, notify }: Props) {
  const [subTab, setSubTab] = useState<'monthly' | 'summary'>('monthly');
  const [activeMonth, setActiveMonth] = useState<string>('พค');
  const [months, setMonths] = useState<MonthMeta[]>([]);
  const [openDays, setOpenDays] = useState<number[]>([]);
  const [students, setStudents] = useState<StudentBasic[]>([]);
  const [grid, setGrid] = useState<Record<string, string>>({});
  const [summaryRows, setSummaryRows] = useState<ReportSummaryRow[]>([]);
  const [totalOpenYear, setTotalOpenYear] = useState(0);
  const [saving, setSaving] = useState(false);

  const loadMonth = useCallback(async () => {
    const [attRes, stdRes] = await Promise.all([
      fetch(
        `/api/pp56/attendance?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}&monthCode=${encodeURIComponent(activeMonth)}`
      ),
      fetch(
        `/api/pp56/students?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
      ),
    ]);
    const attData = await attRes.json();
    const stdData = await stdRes.json();

    setMonths(attData.months || []);
    setOpenDays(attData.openDays || []);
    setStudents(stdData.students || []);

    const nextGrid: Record<string, string> = {};
    for (const r of attData.records || []) {
      nextGrid[`${r.student_id}::${r.day_num}`] = r.status;
    }
    setGrid(nextGrid);
  }, [schoolId, classroomId, activeMonth]);

  const loadSummary = useCallback(async () => {
    const res = await fetch(
      `/api/pp56/reports?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
    );
    const data = await res.json();
    setSummaryRows(data.studentReports || []);
    setTotalOpenYear(data.attendanceSummaryHeader?.totalOpenYear || 0);
  }, [schoolId, classroomId]);

  useEffect(() => {
    if (subTab === 'monthly') loadMonth();
    else loadSummary();
  }, [subTab, loadMonth, loadSummary]);

  const monthInfo = months.find((m) => m.code === activeMonth) || THAI_MONTHS.find((m) => m.code === activeMonth)!;
  const maxDays = monthInfo.daysInMonth;
  const dayNumbers = Array.from({ length: maxDays }, (_, i) => i + 1);

  function toggleOpenDay(day: number) {
    setOpenDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  }

  function cycleCell(studentId: string, day: number) {
    if (!openDays.includes(day)) return;
    const key = `${studentId}::${day}`;
    const cur = grid[key] || '';
    const nextIdx = (CYCLE_ORDER.indexOf(cur as (typeof CYCLE_ORDER)[number]) + 1) % CYCLE_ORDER.length;
    const nextVal = CYCLE_ORDER[nextIdx];
    setGrid((prev) => ({ ...prev, [key]: nextVal }));
  }

  function markAllPresent() {
    const next = { ...grid };
    for (const st of students) {
      for (const d of openDays) {
        if (!next[`${st.id}::${d}`]) {
          next[`${st.id}::${d}`] = '/';
        }
      }
    }
    setGrid(next);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const records: Array<{ student_id: string; day_num: number; status: string }> = [];
      for (const st of students) {
        for (let d = 1; d <= maxDays; d++) {
          const val = grid[`${st.id}::${d}`] || '';
          records.push({ student_id: st.id, day_num: d, status: val });
        }
      }
      const res = await fetch('/api/pp56/attendance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, classroomId, monthCode: activeMonth, openDays, records }),
      });
      if (!res.ok) {
        notify('err', 'บันทึกเวลาเรียนไม่สำเร็จ');
        return;
      }
      notify('ok', `บันทึกเวลาเรียนเดือน${monthInfo.name}เรียบร้อยแล้ว`);
      await loadMonth();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs py-3 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h5 className="font-bold text-base text-slate-900">
            <i className="fa-solid fa-calendar-check text-blue-600 mr-2" />
            บันทึกเวลาเรียน 11 เดือน และสรุปเวลาเรียน
          </h5>
          <div className="text-xs text-slate-500 mt-1">
            คลิกช่องวันที่เพื่อสลับสถานะ: <strong className="text-emerald-600">/ (มา)</strong> •{' '}
            <strong className="text-amber-600">ป (ป่วย)</strong> •{' '}
            <strong className="text-sky-600">ล (ลา)</strong> •{' '}
            <strong className="text-rose-600">ข (ขาด)</strong>
          </div>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
          <button
            onClick={() => setSubTab('monthly')}
            className={`px-3 py-1.5 font-medium ${
              subTab === 'monthly' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            บันทึกรายเดือน
          </button>
          <button
            onClick={() => setSubTab('summary')}
            className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
              subTab === 'summary' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            สรุปเวลาเรียนตลอดปี (80%)
          </button>
        </div>
      </div>

      {subTab === 'monthly' ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="bg-slate-50 py-2.5 px-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {THAI_MONTHS.map((m) => (
                <button
                  key={m.code}
                  onClick={() => setActiveMonth(m.code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    activeMonth === m.code
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {m.code} ({m.term === 1 ? 'ภ.1' : 'ภ.2'})
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={markAllPresent}
                className="rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 text-xs font-semibold"
              >
                <i className="fa-solid fa-check-double mr-1" />
                เช็คมา (/) ทั้งหมด
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold"
              >
                <i className="fa-solid fa-floppy-disk mr-1" />
                {saving ? 'กำลังบันทึก...' : 'บันทึกเดือนนี้'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto table-scroll">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="border border-slate-200 px-2 py-2 text-center sticky-col-1 bg-slate-50 min-w-[48px]">เลขที่</th>
                  <th className="border border-slate-200 px-3 py-2 text-left sticky-col-2 bg-slate-50 min-w-[170px]">ชื่อ - สกุล</th>
                  {dayNumbers.map((d) => {
                    const isOpen = openDays.includes(d);
                    return (
                      <th
                        key={d}
                        onClick={() => toggleOpenDay(d)}
                        title="คลิกเพื่อเปิด/ปิดวันเรียน"
                        className={`border border-slate-200 py-2 text-center cursor-pointer min-w-[30px] ${
                          isOpen ? 'bg-blue-50 text-blue-700 font-bold' : 'bg-slate-100 text-slate-400 line-through'
                        }`}
                      >
                        {d}
                      </th>
                    );
                  })}
                  <th className="border border-slate-200 px-2 py-2 text-center bg-emerald-50 text-emerald-700">มา</th>
                  <th className="border border-slate-200 px-2 py-2 text-center bg-amber-50 text-amber-700">ป</th>
                  <th className="border border-slate-200 px-2 py-2 text-center bg-sky-50 text-sky-700">ล</th>
                  <th className="border border-slate-200 px-2 py-2 text-center bg-rose-50 text-rose-700">ข</th>
                </tr>
              </thead>
              <tbody>
                {students.map((st) => {
                  let cntP = 0, cntS = 0, cntL = 0, cntA = 0;
                  for (const d of openDays) {
                    const v = grid[`${st.id}::${d}`];
                    if (v === '/') cntP++;
                    else if (v === 'ป') cntS++;
                    else if (v === 'ล') cntL++;
                    else if (v === 'ข') cntA++;
                  }
                  return (
                    <tr key={st.id} className="bg-white">
                      <td className="border border-slate-200 py-1.5 text-center font-semibold sticky-col-1 bg-white">{st.roll_no}</td>
                      <td className="border border-slate-200 px-3 py-1.5 sticky-col-2 bg-white whitespace-nowrap">
                        {st.prefix}{st.first_name} {st.last_name}
                      </td>
                      {dayNumbers.map((d) => {
                        const isOpen = openDays.includes(d);
                        const v = grid[`${st.id}::${d}`] || '';
                        const cls = !isOpen
                          ? 'bg-slate-100 text-slate-300'
                          : v === '/'
                          ? 'text-emerald-600 font-bold'
                          : v === 'ป'
                          ? 'bg-amber-50 text-amber-700 font-bold'
                          : v === 'ล'
                          ? 'bg-sky-50 text-sky-700 font-bold'
                          : v === 'ข'
                          ? 'bg-rose-50 text-rose-700 font-bold'
                          : 'text-slate-400';
                        return (
                          <td
                            key={d}
                            onClick={() => cycleCell(st.id, d)}
                            className={`border border-slate-200 text-center py-1.5 ${isOpen ? 'cursor-pointer select-none' : ''} ${cls}`}
                          >
                            {isOpen ? v || '·' : ''}
                          </td>
                        );
                      })}
                      <td className="border border-slate-200 px-2 text-center font-bold text-emerald-600">{cntP}</td>
                      <td className="border border-slate-200 px-2 text-center font-semibold text-amber-600">{cntS}</td>
                      <td className="border border-slate-200 px-2 text-center font-semibold text-sky-600">{cntL}</td>
                      <td className="border border-slate-200 px-2 text-center font-semibold text-rose-600">{cntA}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">
            วันเปิดเรียนเดือน{monthInfo.name}: <strong className="text-slate-900">{openDays.length} วัน</strong> (คลิกที่เลขวันที่บนหัวตารางเพื่อเปิด/ปิดวันหยุด)
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
            <h6 className="font-bold text-sm text-slate-900">
              สรุปเวลาเรียนตลอดปีการศึกษา (วันเปิดเรียนรวม {totalOpenYear} วัน)
            </h6>
            <span className="text-xs text-slate-500">เกณฑ์ผ่านเวลาเรียน: ร้อยละ 80 ขึ้นไป</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-center">ที่</th>
                  <th className="px-3 py-2">ชื่อ - สกุล</th>
                  {THAI_MONTHS.map((m) => (
                    <th key={m.code} className="px-2 py-2 text-center">{m.code}</th>
                  ))}
                  <th className="px-2 py-2 text-center bg-blue-50 text-blue-700">ภ.1</th>
                  <th className="px-2 py-2 text-center bg-blue-50 text-blue-700">ภ.2</th>
                  <th className="px-2 py-2 text-center bg-emerald-50 text-emerald-700">มา</th>
                  <th className="px-2 py-2 text-center">ป่วย</th>
                  <th className="px-2 py-2 text-center">ลา</th>
                  <th className="px-2 py-2 text-center">ขาด</th>
                  <th className="px-3 py-2 text-center">ร้อยละ</th>
                  <th className="px-3 py-2 text-center">ผลประเมิน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summaryRows.map((sr) => (
                  <tr key={sr.student.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-center font-semibold">{sr.student.roll_no}</td>
                    <td className="px-3 py-2 font-semibold">{sr.fullName}</td>
                    {THAI_MONTHS.map((m) => (
                      <td key={m.code} className="px-2 py-2 text-center">
                        {sr.attendance.byMonth[m.code]?.present ?? 0}
                      </td>
                    ))}
                    <td className="px-2 py-2 text-center font-semibold">{sr.attendance.term1Present}</td>
                    <td className="px-2 py-2 text-center font-semibold">{sr.attendance.term2Present}</td>
                    <td className="px-2 py-2 text-center font-bold text-emerald-600">{sr.attendance.totalPresent}</td>
                    <td className="px-2 py-2 text-center">{sr.attendance.totalSick}</td>
                    <td className="px-2 py-2 text-center">{sr.attendance.totalLeave}</td>
                    <td className="px-2 py-2 text-center">{sr.attendance.totalAbsent}</td>
                    <td className="px-3 py-2 text-center font-bold">
                      {sr.attendance.percent !== null ? `${sr.attendance.percent}%` : '-'}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {sr.attendance.passed === null ? (
                        '-'
                      ) : sr.attendance.passed ? (
                        <span className="rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 font-semibold">ผ่าน</span>
                      ) : (
                        <span className="rounded-full bg-rose-50 text-rose-700 px-2 py-0.5 font-semibold">ไม่ผ่าน</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
