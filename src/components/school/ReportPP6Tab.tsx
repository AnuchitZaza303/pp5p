'use client';

import React, { useCallback, useEffect, useState } from 'react';

interface Props {
  schoolId: string;
  classroomId: string;
}

export default function ReportPP6Tab({ schoolId, classroomId }: Props) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [report, setReport] = useState<any>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [mode, setMode] = useState<'annual' | 'term1'>('annual');

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/pp56/reports?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
    );
    const data = await res.json();
    setReport(data);
    const list = data.studentReports || [];
    if (
      list.length > 0 &&
      (!selectedStudentId || !list.some((s: { student: { id: string } }) => s.student.id === selectedStudentId))
    ) {
      setSelectedStudentId(list[0].student.id);
    }
  }, [schoolId, classroomId, selectedStudentId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!report) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-8 text-center text-sm text-slate-500">
        <i className="fa-solid fa-spinner fa-spin mr-2" /> กำลังโหลดข้อมูล ปพ.6...
      </div>
    );
  }

  const sp = report.schoolProfile || {};
  const cl = report.classroom || {};
  const studentReports = report.studentReports || [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const active = studentReports.find((s: any) => s.student.id === selectedStudentId) || studentReports[0];

  if (!active) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-8 text-center text-sm text-slate-500">
        ยังไม่มีรายชื่อนักเรียนในห้องนี้ กรุณาเพิ่มนักเรียนก่อนออกใบ ปพ.6
      </div>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const basicSubjects = active.subjectResults.filter((r: any) => r.subject_type === 'พื้นฐาน');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const extraSubjects = active.subjectResults.filter((r: any) => r.subject_type === 'เพิ่มเติม');

  return (
    <div className="flex flex-col gap-3">
      <div className="no-print bg-white border border-slate-200 rounded-2xl shadow-xs py-3 px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-sm text-slate-900">
            <i className="fa-solid fa-user-graduate text-blue-600 mr-2" />
            เลือกนักเรียน:
          </span>
          <select
            value={active.student.id}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs min-w-[280px]"
          >
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {studentReports.map((sr: any) => (
              <option key={sr.student.id} value={sr.student.id}>
                เลขที่ {sr.student.roll_no} — {sr.fullName} ({sr.student.student_code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
            <button
              onClick={() => setMode('annual')}
              className={`px-3 py-1.5 font-medium ${
                mode === 'annual' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              ปพ.6 (รายปี)
            </button>
            <button
              onClick={() => setMode('term1')}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
                mode === 'term1' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              ปพ.6 (ภ1 - ภาคเรียนที่ 1)
            </button>
          </div>
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 text-xs font-semibold"
          >
            <i className="fa-solid fa-print mr-1.5" />
            พิมพ์ใบ ปพ.6
          </button>
        </div>
      </div>

      {/* Printable A4 ปพ.6 */}
      <div className="print-sheet bg-white border border-slate-200 rounded-2xl shadow-xs p-5 md:p-8 mx-auto w-full max-w-[900px] text-slate-900">
        <div className="text-center mb-5 space-y-1">
          <h5 className="font-bold text-base">แบบรายงานผลการพัฒนาคุณภาพของผู้เรียนรายบุคคล (ปพ.6)</h5>
          <div className="text-sm font-semibold">
            {sp.school_name} ตำบล{sp.subdistrict} อำเภอ{sp.district} จังหวัด{sp.province}
          </div>
          <div className="text-slate-500 text-xs">{sp.affiliation}</div>
          <div className="text-sm font-bold pt-1">
            ชั้น{cl.grade_level} ปีการศึกษา {cl.academic_year} {mode === 'term1' ? 'ภาคเรียนที่ 1' : ''}
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-2 text-sm border border-slate-200 rounded-xl px-4 py-2.5 mb-3 bg-slate-50">
          <div><strong>ชื่อ:</strong> {active.fullName}</div>
          <div><strong>เลขประจำตัว:</strong> {active.student.student_code}</div>
          <div><strong>เลขที่:</strong> {active.student.roll_no}</div>
        </div>

        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-50">
            <tr>
              <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 text-center w-[90px]">รหัสวิชา</th>
              <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 text-left">รายวิชา</th>
              <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 text-center w-[80px]">
                เวลาเรียน<br />ชม./ปี
              </th>
              {mode === 'annual' ? (
                <th colSpan={4} className="border border-slate-300 px-2 py-1 text-center">การประเมินผลสัมฤทธิ์</th>
              ) : (
                <th colSpan={2} className="border border-slate-300 px-2 py-1 text-center">การประเมินผลสัมฤทธิ์ (ภาคเรียนที่ 1)</th>
              )}
            </tr>
            <tr>
              {mode === 'annual' ? (
                <>
                  <th className="border border-slate-300 px-2 py-1 text-center">ภาคเรียนที่ 1<br />(100)</th>
                  <th className="border border-slate-300 px-2 py-1 text-center">ภาคเรียนที่ 2<br />(100)</th>
                  <th className="border border-slate-300 px-2 py-1 text-center">คะแนนเฉลี่ย<br />รวมทั้งปี (100)</th>
                  <th className="border border-slate-300 px-2 py-1 text-center font-bold">ผลการเรียน</th>
                </>
              ) : (
                <>
                  <th className="border border-slate-300 px-2 py-1 text-center">คะแนน (100)</th>
                  <th className="border border-slate-300 px-2 py-1 text-center font-bold">ผลการเรียน</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-slate-50 font-bold">
              <td colSpan={mode === 'annual' ? 7 : 5} className="border border-slate-300 px-2 py-1.5">รายวิชาพื้นฐาน</td>
            </tr>
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {basicSubjects.map((r: any) => (
              <tr key={r.subjectId}>
                <td className="border border-slate-300 px-2 py-1 text-center font-mono">{r.subject_code}</td>
                <td className="border border-slate-300 px-2 py-1">{r.subject_name}</td>
                <td className="border border-slate-300 px-2 py-1 text-center">{r.hours_per_year}</td>
                {mode === 'annual' ? (
                  <>
                    <td className="border border-slate-300 px-2 py-1 text-center">{r.term1Total ?? '-'}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center">{r.term2Total ?? '-'}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center">{r.annualTotal ?? '-'}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-bold">{r.finalDisplayGrade || '-'}</td>
                  </>
                ) : (
                  <>
                    <td className="border border-slate-300 px-2 py-1 text-center">{r.term1Total ?? '-'}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-bold">{r.term1Grade ?? '-'}</td>
                  </>
                )}
              </tr>
            ))}

            {extraSubjects.length > 0 && (
              <>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={mode === 'annual' ? 7 : 5} className="border border-slate-300 px-2 py-1.5">รายวิชาเพิ่มเติม</td>
                </tr>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {extraSubjects.map((r: any) => (
                  <tr key={r.subjectId}>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">{r.subject_code}</td>
                    <td className="border border-slate-300 px-2 py-1">{r.subject_name}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center">{r.hours_per_year}</td>
                    {mode === 'annual' ? (
                      <>
                        <td className="border border-slate-300 px-2 py-1 text-center">{r.term1Total ?? '-'}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center">{r.term2Total ?? '-'}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center">{r.annualTotal ?? '-'}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center font-bold">{r.finalDisplayGrade || '-'}</td>
                      </>
                    ) : (
                      <>
                        <td className="border border-slate-300 px-2 py-1 text-center">{r.term1Total ?? '-'}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center font-bold">{r.term1Grade ?? '-'}</td>
                      </>
                    )}
                  </tr>
                ))}
              </>
            )}

            <tr className="bg-slate-50 font-bold">
              <td colSpan={mode === 'annual' ? 7 : 5} className="border border-slate-300 px-2 py-1.5">กิจกรรมพัฒนาผู้เรียน</td>
            </tr>
            {[
              { name: 'กิจกรรมลูกเสือ เนตรนารี', hrs: 30, val: active.activities.scout },
              { name: 'กิจกรรมแนะแนว', hrs: 40, val: active.activities.guidance },
              { name: `กิจกรรมชุมนุม ${active.activities.club_name || ''}`, hrs: 40, val: active.activities.club },
              { name: 'กิจกรรมเพื่อสังคมและสาธารณประโยชน์', hrs: 10, val: active.activities.social_service },
            ].map((act) => (
              <tr key={act.name}>
                <td className="border border-slate-300 px-2 py-1"></td>
                <td className="border border-slate-300 px-2 py-1">{act.name}</td>
                <td className="border border-slate-300 px-2 py-1 text-center">{act.hrs}</td>
                <td colSpan={mode === 'annual' ? 4 : 2} className="border border-slate-300 px-2 py-1 text-center font-semibold">
                  {act.val}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5 items-start">
          <div>
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-left">สรุปผลการประเมิน</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-center w-[110px]">ผลการประเมิน</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">ผลการเรียนเฉลี่ย (GPA)</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-center font-bold text-sm">
                    {mode === 'annual'
                      ? active.gpaAnnual !== null
                        ? active.gpaAnnual.toFixed(2)
                        : '-'
                      : active.gpaTerm1 !== null
                      ? active.gpaTerm1.toFixed(2)
                      : '-'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">คุณลักษณะอันพึงประสงค์ของสถานศึกษา</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-center font-semibold">{active.characteristics.levelLabel || '-'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">การอ่าน คิดวิเคราะห์ และเขียน</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-center font-semibold">{active.reading.levelLabel || '-'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">การเข้าร่วมกิจกรรมพัฒนาผู้เรียน</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-center font-semibold">{active.activities.overall}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">การประเมินเวลาเรียน (เกณฑ์ 80%)</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-center font-semibold">
                    {active.attendance.percent !== null
                      ? `${active.attendance.percent}% (${active.attendance.passed ? 'ผ่าน' : 'ไม่ผ่าน'})`
                      : '-'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="text-center text-xs pt-2 flex flex-col gap-6">
            <div>
              <div className="mb-8">ลงชื่อ.................................................. ครูประจำชั้น</div>
              <div>({cl.homeroom_teacher_1_name || '........................................'})</div>
            </div>
            <div>
              <div className="mb-8">ลงชื่อ.................................................. ผู้อนุมัติ</div>
              <div>({cl.director_name || '........................................'})</div>
              <div className="text-slate-500">{cl.director_acting_note || cl.director_position || 'ผู้อำนวยการโรงเรียน'}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
