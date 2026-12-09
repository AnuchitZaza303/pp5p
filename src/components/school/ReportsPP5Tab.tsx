'use client';

import React, { useCallback, useEffect, useState } from 'react';

interface Props {
  schoolId: string;
  classroomId: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

export default function ReportsPP5Tab({ schoolId, classroomId, notify }: Props) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [report, setReport] = useState<any>(null);
  const [view, setView] = useState<'pp5' | 'gpa' | 'charts'>('pp5');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/pp56/reports?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
    );
    const data = await res.json();
    setReport(data);
  }, [schoolId, classroomId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleExportExcel() {
    setExporting(true);
    try {
      const res = await fetch('/api/pp56/excel/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, classroomId }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'ส่งออก Excel ไม่สำเร็จ');
        return;
      }
      notify('ok', `สร้างและบันทึกไฟล์ ${data.originalName} ลงในโฟลเดอร์โรงเรียนแล้ว`);
      window.open(data.downloadUrl, '_blank');
    } finally {
      setExporting(false);
    }
  }

  if (!report) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-8 text-center text-sm text-slate-500">
        <i className="fa-solid fa-spinner fa-spin mr-2" /> กำลังประมวลผลรายงาน ปพ.5...
      </div>
    );
  }

  const sp = report.schoolProfile || {};
  const cl = report.classroom || {};
  const dists = report.subjectDistributions || [];
  const studentReports = report.studentReports || [];
  const totalStudents = studentReports.length;

  return (
    <div className="flex flex-col gap-3">
      <div className="no-print bg-white border border-slate-200 rounded-2xl shadow-xs py-3 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
          <button
            onClick={() => setView('pp5')}
            className={`px-3 py-1.5 font-medium ${
              view === 'pp5' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            หน้าปก / สรุปผล ปพ.5
          </button>
          <button
            onClick={() => setView('gpa')}
            className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
              view === 'gpa' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            สรุปเกรดรายบุคคล (Pสรุปเกรด)
          </button>
          <button
            onClick={() => setView('charts')}
            className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
              view === 'charts' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            แผนภูมิสถิติ (Pแผนภูมิ)
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportExcel}
            disabled={exporting}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-semibold"
          >
            <i className="fa-solid fa-file-excel mr-1.5" />
            {exporting ? 'กำลังสร้างไฟล์...' : 'ส่งออก Excel (.xlsx) ลงโฟลเดอร์'}
          </button>
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 text-xs font-semibold"
          >
            <i className="fa-solid fa-print mr-1.5" />
            พิมพ์ / บันทึก PDF
          </button>
        </div>
      </div>

      {view === 'pp5' && (
        <div className="print-sheet bg-white border border-slate-200 rounded-2xl shadow-xs p-5 md:p-8 text-slate-900">
          <div className="text-right font-bold text-sm mb-1">ปพ.5</div>
          <h4 className="text-center text-lg font-bold mb-4">สมุดบันทึกการพัฒนาคุณภาพผู้เรียน</h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm leading-relaxed mb-5 border border-slate-200 rounded-xl p-4 bg-slate-50">
            <div><strong>โรงเรียน:</strong> {sp.school_name}</div>
            <div><strong>สังกัด:</strong> {sp.affiliation}</div>
            <div>
              <strong>ที่ตั้ง:</strong> ต.{sp.subdistrict} อ.{sp.district} จ.{sp.province}
            </div>
            <div>
              <strong>ชั้น:</strong> {cl.grade_level} ห้อง {cl.room_name} <strong className="ml-3">ปีการศึกษา:</strong> {cl.academic_year}
            </div>
            <div><strong>ครูประจำชั้น:</strong> {cl.homeroom_teacher_1_name || '-'}</div>
            <div><strong>ผู้อำนวยการโรงเรียน:</strong> {cl.director_name || '-'}</div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 text-center">รหัสวิชา</th>
                    <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 text-left">รายวิชา</th>
                    <th colSpan={8} className="border border-slate-300 px-2 py-1 text-center">จำนวนคนที่ได้ระดับผลการเรียน</th>
                  </tr>
                  <tr>
                    {['4', '3.5', '3', '2.5', '2', '1.5', '1', '0'].map((g) => (
                      <th key={g} className="border border-slate-300 px-1.5 py-1 text-center">{g}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {dists.map((d: any) => (
                    <tr key={d.subjectId}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{d.subject_code}</td>
                      <td className="border border-slate-300 px-2 py-1">{d.subject_name}</td>
                      {['4', '3.5', '3', '2.5', '2', '1.5', '1', '0'].map((g) => (
                        <td key={g} className="border border-slate-300 px-1.5 py-1 text-center">{d.counts[g]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-5 flex flex-col gap-3">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">ผลการประเมิน</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">ดีเยี่ยม</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">ดี</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">ผ่าน</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">ไม่ผ่าน</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5">คุณลักษณะอันพึงประสงค์</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.charCounts['3']}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.charCounts['2']}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.charCounts['1']}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.charCounts['0']}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5">การอ่าน คิดวิเคราะห์ และเขียน</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.readCounts['3']}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.readCounts['2']}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.readCounts['1']}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{report.readCounts['0']}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5">กิจกรรมพัฒนาผู้เรียน</td>
                    <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-center bg-emerald-50">
                      ผ่าน: <strong>{report.actCounts.pass}</strong>
                    </td>
                    <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-center bg-rose-50">
                      ไม่ผ่าน: <strong>{report.actCounts.fail}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>

              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">การอนุมัติผลการเรียน</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">ชาย</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">หญิง</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">รวม</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: 'จำนวนนักเรียนในบัญชี', data: report.enrollmentSummary.inRegistry },
                    { label: 'จำนวนนักเรียนที่เข้าระหว่างปี', data: report.enrollmentSummary.transferredIn },
                    { label: 'จำนวนนักเรียนที่ออกระหว่างปี', data: report.enrollmentSummary.transferredOut },
                    { label: 'จำนวนนักเรียนที่ตัดสินให้ซ้ำชั้น', data: report.enrollmentSummary.repeat },
                    { label: 'จำนวนนักเรียนที่ตัดสินให้เลื่อนชั้นปลายปี', data: report.enrollmentSummary.promoted },
                  ].map((r) => (
                    <tr key={r.label}>
                      <td className="border border-slate-300 px-2 py-1.5">{r.label}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{r.data.male}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{r.data.female}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">{r.data.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-10 pt-4 text-center text-xs">
            <div>
              <div className="mb-8">ลงชื่อ..................................................</div>
              <div>({cl.head_academic_name || '........................................'})</div>
              <div className="text-slate-500">{cl.head_academic_position || 'หัวหน้างานวิชาการ'}</div>
            </div>
            <div>
              <div className="mb-8">ลงชื่อ..................................................</div>
              <div>({cl.homeroom_teacher_1_name || '........................................'})</div>
              <div className="text-slate-500">ครูประจำชั้น</div>
            </div>
            <div>
              <div>อนุมัติผลการเรียน เมื่อวันที่ {cl.approval_day} {cl.approval_month} {cl.approval_year}</div>
              <div className="mt-4 mb-8">ลงชื่อ.................................................. ผู้อนุมัติ</div>
              <div>({cl.director_name || '........................................'})</div>
              <div className="text-slate-500">{cl.director_acting_note || cl.director_position || 'ผู้อำนวยการโรงเรียน'}</div>
            </div>
          </div>
        </div>
      )}

      {view === 'gpa' && (
        <div className="print-sheet bg-white border border-slate-200 rounded-2xl shadow-xs p-5">
          <h5 className="font-bold text-base mb-3 text-slate-900">
            แบบสรุประดับผลการเรียนรายบุคคล (Pสรุปเกรด) — {cl.grade_level} ปีการศึกษา {cl.academic_year}
          </h5>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="border border-slate-300 px-2 py-2 text-center">เลขที่</th>
                  <th className="border border-slate-300 px-3 py-2 text-left min-w-[160px]">ชื่อ - สกุล</th>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {report.subjects.map((s: any) => (
                    <th key={s.id} className="border border-slate-300 px-2 py-2 text-center min-w-[72px]">
                      <div className="font-mono">{s.subject_code}</div>
                      <div className="truncate max-w-[80px] mx-auto">{s.subject_name}</div>
                    </th>
                  ))}
                  <th className="border border-slate-300 px-2 py-2 text-center bg-blue-50 text-blue-700 font-bold">GPA</th>
                  <th className="border border-slate-300 px-2 py-2 text-center bg-emerald-50 text-emerald-700">คุณลักษณะฯ</th>
                  <th className="border border-slate-300 px-2 py-2 text-center bg-emerald-50 text-emerald-700">การอ่านฯ</th>
                  <th className="border border-slate-300 px-2 py-2 text-center bg-emerald-50 text-emerald-700">พัฒนาผู้เรียน</th>
                </tr>
              </thead>
              <tbody>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {studentReports.map((sr: any) => (
                  <tr key={sr.student.id}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold">{sr.student.roll_no}</td>
                    <td className="border border-slate-300 px-3 py-1.5 font-semibold">{sr.fullName}</td>
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {sr.subjectResults.map((r: any) => (
                      <td key={r.subjectId} className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                        {r.finalDisplayGrade || '-'}
                      </td>
                    ))}
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-blue-600">
                      {sr.gpaAnnual !== null ? sr.gpaAnnual.toFixed(2) : '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{sr.characteristics.levelLabel || '-'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{sr.reading.levelLabel || '-'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{sr.activities.overall}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'charts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl shadow-xs p-5">
            <h5 className="font-bold text-base text-slate-900 mb-4">
              <i className="fa-solid fa-chart-bar text-blue-600 mr-2" />
              แผนภูมิสรุปคะแนนเฉลี่ยรายวิชา (Pแผนภูมิ)
            </h5>
            <div className="flex flex-col gap-3">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {dists.map((d: any) => (
                <div key={d.subjectId} className="flex items-center gap-3 text-xs">
                  <div className="font-semibold truncate w-[210px] shrink-0">
                    {d.subject_code} {d.subject_name}
                  </div>
                  <div className="flex-1 h-5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 text-white text-[11px] font-semibold flex items-center justify-end pr-2 rounded-full"
                      style={{ width: `${Math.min(100, d.avgScore)}%` }}
                    >
                      {d.avgScore >= 15 ? `${d.avgScore}%` : ''}
                    </div>
                  </div>
                  <div className="font-bold text-right w-14 shrink-0 tabular-nums">{d.avgScore}%</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5">
            <h6 className="font-bold text-sm text-slate-900 mb-3">แผนภูมิคุณลักษณะอันพึงประสงค์ (Pแผนภูมิ2)</h6>
            <div className="flex flex-col gap-2.5 text-xs">
              {[
                { key: '3', label: 'ดีเยี่ยม (3)', bar: 'bg-emerald-500' },
                { key: '2', label: 'ดี (2)', bar: 'bg-blue-500' },
                { key: '1', label: 'ผ่าน (1)', bar: 'bg-amber-500' },
                { key: '0', label: 'ไม่ผ่าน (0)', bar: 'bg-rose-500' },
              ].map((item) => {
                const cnt = report.charCounts[item.key] || 0;
                const pct = totalStudents > 0 ? Math.round((cnt / totalStudents) * 100) : 0;
                return (
                  <div key={item.key} className="flex items-center gap-2">
                    <div className="w-[90px] shrink-0">{item.label}</div>
                    <div className="flex-1 h-4 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-right font-semibold w-[85px] shrink-0 tabular-nums">
                      {cnt} คน ({pct}%)
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5">
            <h6 className="font-bold text-sm text-slate-900 mb-3">แผนภูมิการอ่าน คิดวิเคราะห์ และเขียน</h6>
            <div className="flex flex-col gap-2.5 text-xs">
              {[
                { key: '3', label: 'ดีเยี่ยม (3)', bar: 'bg-emerald-500' },
                { key: '2', label: 'ดี (2)', bar: 'bg-blue-500' },
                { key: '1', label: 'ผ่าน (1)', bar: 'bg-amber-500' },
                { key: '0', label: 'ไม่ผ่าน (0)', bar: 'bg-rose-500' },
              ].map((item) => {
                const cnt = report.readCounts[item.key] || 0;
                const pct = totalStudents > 0 ? Math.round((cnt / totalStudents) * 100) : 0;
                return (
                  <div key={item.key} className="flex items-center gap-2">
                    <div className="w-[90px] shrink-0">{item.label}</div>
                    <div className="flex-1 h-4 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-right font-semibold w-[85px] shrink-0 tabular-nums">
                      {cnt} คน ({pct}%)
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
