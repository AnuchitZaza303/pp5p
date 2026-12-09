'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CHARACTERISTIC_GROUPS,
  computeActivitySummary,
  computeCharacteristicAssessment,
  computeReadingAssessment,
  READING_INDICATORS,
} from '@/lib/pp56-calc';

interface StudentBasic {
  id: string;
  roll_no: number;
  prefix: string;
  first_name: string;
  last_name: string;
}

interface Props {
  schoolId: string;
  classroomId: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

export default function AssessmentsTab({ schoolId, classroomId, notify }: Props) {
  const [subTab, setSubTab] = useState<'reading' | 'characteristics' | 'activities'>('reading');
  const [readingRows, setReadingRows] = useState<
    Array<{
      student: StudentBasic;
      data: { q1: number | null; q2: number | null; q3: number | null; q4: number | null; q5: number | null; note: string };
    }>
  >([]);
  const [charRows, setCharRows] = useState<Array<{ student: StudentBasic; scores: Record<string, number | null> }>>([]);
  const [actRows, setActRows] = useState<
    Array<{
      student: StudentBasic;
      data: { guidance: string; scout: string; club: string; club_name: string; social_service: string };
    }>
  >([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/pp56/assessments?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
    );
    const data = await res.json();
    setReadingRows(data.reading || []);
    setCharRows(data.characteristics || []);
    setActRows(data.activities || []);
  }, [schoolId, classroomId]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveCurrent() {
    setSaving(true);
    try {
      let entries: unknown[] = [];
      if (subTab === 'reading') {
        entries = readingRows.map((r) => ({ student_id: r.student.id, ...r.data }));
      } else if (subTab === 'characteristics') {
        entries = charRows.map((r) => ({ student_id: r.student.id, scores: r.scores }));
      } else {
        entries = actRows.map((r) => ({ student_id: r.student.id, ...r.data }));
      }

      const res = await fetch('/api/pp56/assessments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, classroomId, type: subTab, entries }),
      });
      if (!res.ok) {
        notify('err', 'บันทึกผลการประเมินไม่สำเร็จ');
        return;
      }
      notify('ok', 'บันทึกผลการประเมินเรียบร้อยแล้ว');
      await load();
    } finally {
      setSaving(false);
    }
  }

  function fillAllReading(val: number) {
    setReadingRows((prev) =>
      prev.map((r) => ({
        ...r,
        data: { ...r.data, q1: val, q2: val, q3: val, q4: val, q5: val },
      }))
    );
  }

  function fillAllChar(val: number) {
    const allKeys = CHARACTERISTIC_GROUPS.flatMap((g) => g.indicators.map((i) => i.key));
    const map: Record<string, number> = {};
    allKeys.forEach((k) => { map[k] = val; });
    setCharRows((prev) => prev.map((r) => ({ ...r, scores: { ...map } })));
  }

  function fillAllActivitiesPass() {
    setActRows((prev) =>
      prev.map((r) => ({
        ...r,
        data: { ...r.data, guidance: 'ผ่าน', scout: 'ผ่าน', club: 'ผ่าน', social_service: 'ผ่าน' },
      }))
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs py-3 px-5 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div>
          <h5 className="font-bold text-base text-slate-900">
            <i className="fa-solid fa-award text-blue-600 mr-2" />
            การประเมินคุณลักษณะ การอ่านฯ และกิจกรรมพัฒนาผู้เรียน
          </h5>
          <div className="text-xs text-slate-500 mt-1">เกณฑ์ระดับ 0–3: 3=ดีเยี่ยม, 2=ดี, 1=ผ่าน, 0=ไม่ผ่าน</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
            <button
              onClick={() => setSubTab('reading')}
              className={`px-3 py-1.5 font-medium ${
                subTab === 'reading' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              การอ่าน คิดวิเคราะห์ เขียน
            </button>
            <button
              onClick={() => setSubTab('characteristics')}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
                subTab === 'characteristics' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              คุณลักษณะ 8 ประการ
            </button>
            <button
              onClick={() => setSubTab('activities')}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
                subTab === 'activities' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              กิจกรรมพัฒนาผู้เรียน
            </button>
          </div>
          <button
            onClick={saveCurrent}
            disabled={saving}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold"
          >
            <i className="fa-solid fa-floppy-disk mr-1" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกผลการประเมิน'}
          </button>
        </div>
      </div>

      {subTab === 'reading' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="bg-slate-50 py-2.5 px-5 border-b border-slate-200 flex justify-between items-center flex-wrap gap-2">
            <span className="text-xs text-slate-500">ประเมินตัวชี้วัด 5 ข้อ (การอ่าน 2 ข้อ, คิดวิเคราะห์ 2 ข้อ, การเขียน 1 ข้อ)</span>
            <button
              onClick={() => fillAllReading(3)}
              className="rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1 text-xs font-semibold"
            >
              <i className="fa-solid fa-wand-magic-sparkles mr-1" /> ตั้งค่าระดับ 3 (ดีเยี่ยม) ทั้งห้อง
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-center">เลขที่</th>
                  <th className="px-3 py-2">ชื่อ - สกุล</th>
                  {READING_INDICATORS.map((ind, idx) => (
                    <th key={ind.key} className="px-2 py-2 text-center" title={ind.label}>
                      ข้อ {idx + 1} ({ind.group})
                    </th>
                  ))}
                  <th className="px-3 py-2 text-center bg-blue-50 text-blue-700">สรุประดับ</th>
                  <th className="px-3 py-2 text-center bg-emerald-50 text-emerald-700">ผลการประเมิน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {readingRows.map((row) => {
                  const comp = computeReadingAssessment(row.data);
                  return (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 text-center font-semibold">{row.student.roll_no}</td>
                      <td className="px-3 py-2 font-semibold">
                        {row.student.prefix}{row.student.first_name} {row.student.last_name}
                      </td>
                      {(['q1', 'q2', 'q3', 'q4', 'q5'] as const).map((k) => (
                        <td key={k} className="px-2 py-1 text-center">
                          <select
                            value={row.data[k] ?? ''}
                            onChange={(e) => {
                              const v = e.target.value === '' ? null : Number(e.target.value);
                              setReadingRows((prev) =>
                                prev.map((r) =>
                                  r.student.id === row.student.id ? { ...r, data: { ...r.data, [k]: v } } : r
                                )
                              );
                            }}
                            className="w-[65px] rounded border border-slate-200 bg-white py-1 px-1.5 text-xs mx-auto"
                          >
                            <option value="">-</option>
                            <option value="3">3</option>
                            <option value="2">2</option>
                            <option value="1">1</option>
                            <option value="0">0</option>
                          </select>
                        </td>
                      ))}
                      <td className="px-3 py-2 text-center font-bold text-blue-600">{comp.levelCode || '-'}</td>
                      <td className="px-3 py-2 text-center font-bold text-emerald-600">{comp.levelLabel || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'characteristics' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="bg-slate-50 py-2.5 px-5 border-b border-slate-200 flex justify-between items-center flex-wrap gap-2">
            <span className="text-xs text-slate-500">ประเมินคุณลักษณะ 8 ด้าน (18 ตัวชี้วัดย่อย 1.1 – 8.2)</span>
            <button
              onClick={() => fillAllChar(3)}
              className="rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1 text-xs font-semibold"
            >
              <i className="fa-solid fa-wand-magic-sparkles mr-1" /> ตั้งค่าระดับ 3 ทั้งหมด
            </button>
          </div>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="border border-slate-200 px-2 py-2 text-center sticky-col-1 bg-slate-50">เลขที่</th>
                  <th className="border border-slate-200 px-3 py-2 text-left sticky-col-2 bg-slate-50 min-w-[160px]">ชื่อ - สกุล</th>
                  {CHARACTERISTIC_GROUPS.flatMap((g) =>
                    g.indicators.map((ind) => (
                      <th key={ind.key} className="border border-slate-200 px-1 py-2 text-center" title={`${g.title}: ${ind.label}`}>
                        {ind.key}
                      </th>
                    ))
                  )}
                  <th className="border border-slate-200 px-2 py-2 text-center bg-blue-50 text-blue-700">ระดับ</th>
                  <th className="border border-slate-200 px-3 py-2 text-center bg-emerald-50 text-emerald-700">สรุปผล</th>
                </tr>
              </thead>
              <tbody>
                {charRows.map((row) => {
                  const comp = computeCharacteristicAssessment(row.scores);
                  return (
                    <tr key={row.student.id} className="bg-white">
                      <td className="border border-slate-200 px-2 py-1 text-center font-semibold sticky-col-1 bg-white">{row.student.roll_no}</td>
                      <td className="border border-slate-200 px-3 py-1 font-semibold sticky-col-2 bg-white whitespace-nowrap">
                        {row.student.prefix}{row.student.first_name} {row.student.last_name}
                      </td>
                      {CHARACTERISTIC_GROUPS.flatMap((g) =>
                        g.indicators.map((ind) => (
                          <td key={ind.key} className="border border-slate-200 px-1 py-1 text-center">
                            <select
                              value={row.scores[ind.key] ?? ''}
                              onChange={(e) => {
                                const v = e.target.value === '' ? null : Number(e.target.value);
                                setCharRows((prev) =>
                                  prev.map((r) =>
                                    r.student.id === row.student.id
                                      ? { ...r, scores: { ...r.scores, [ind.key]: v } }
                                      : r
                                  )
                                );
                              }}
                              className="w-[52px] rounded border border-slate-200 bg-white px-1 py-1 text-xs"
                            >
                              <option value="">-</option>
                              <option value="3">3</option>
                              <option value="2">2</option>
                              <option value="1">1</option>
                              <option value="0">0</option>
                            </select>
                          </td>
                        ))
                      )}
                      <td className="border border-slate-200 px-2 py-1 text-center font-bold text-blue-600">{comp.levelCode || '-'}</td>
                      <td className="border border-slate-200 px-3 py-1 text-center font-bold text-emerald-600 whitespace-nowrap">
                        {comp.levelLabel || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'activities' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="bg-slate-50 py-2.5 px-5 border-b border-slate-200 flex justify-between items-center flex-wrap gap-2">
            <span className="text-xs text-slate-500">ประเมิน 4 กิจกรรมหลัก (ผ่านครบทุกกิจกรรม = ผ่าน)</span>
            <button
              onClick={fillAllActivitiesPass}
              className="rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1 text-xs font-semibold"
            >
              <i className="fa-solid fa-wand-magic-sparkles mr-1" /> ตั้งค่า &quot;ผ่าน&quot; ทั้งห้อง
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-center">เลขที่</th>
                  <th className="px-3 py-2">ชื่อ - สกุล</th>
                  <th className="px-3 py-2 text-center">แนะแนว (40 ชม.)</th>
                  <th className="px-3 py-2 text-center">ลูกเสือ/เนตรนารี (30 ชม.)</th>
                  <th className="px-3 py-2 text-center">ชุมนุม (40 ชม.)</th>
                  <th className="px-3 py-2">ชื่อชุมนุม</th>
                  <th className="px-3 py-2 text-center">เพื่อสังคมฯ (10 ชม.)</th>
                  <th className="px-3 py-2 text-center bg-emerald-50 text-emerald-700">สรุปผล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {actRows.map((row) => {
                  const overall = computeActivitySummary(row.data);
                  const updateAct = (field: keyof typeof row.data, val: string) => {
                    setActRows((prev) =>
                      prev.map((r) =>
                        r.student.id === row.student.id ? { ...r, data: { ...r.data, [field]: val } } : r
                      )
                    );
                  };
                  return (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 text-center font-semibold">{row.student.roll_no}</td>
                      <td className="px-3 py-2 font-semibold">
                        {row.student.prefix}{row.student.first_name} {row.student.last_name}
                      </td>
                      {(['guidance', 'scout', 'club'] as const).map((field) => (
                        <td key={field} className="px-2 py-1 text-center">
                          <select
                            value={row.data[field]}
                            onChange={(e) => updateAct(field, e.target.value)}
                            className={`w-[100px] rounded border border-slate-200 bg-white py-1 px-2 text-xs font-semibold mx-auto ${
                              row.data[field] === 'ผ่าน' ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            <option value="ผ่าน">ผ่าน</option>
                            <option value="ไม่ผ่าน">ไม่ผ่าน</option>
                          </select>
                        </td>
                      ))}
                      <td className="px-2 py-1">
                        <input
                          type="text"
                          value={row.data.club_name}
                          onChange={(e) => updateAct('club_name', e.target.value)}
                          placeholder="เช่น ( Sudoku )"
                          className="w-[150px] rounded border border-slate-200 py-1 px-2 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1 text-center">
                        <select
                          value={row.data.social_service}
                          onChange={(e) => updateAct('social_service', e.target.value)}
                          className={`w-[100px] rounded border border-slate-200 bg-white py-1 px-2 text-xs font-semibold mx-auto ${
                            row.data.social_service === 'ผ่าน' ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          <option value="ผ่าน">ผ่าน</option>
                          <option value="ไม่ผ่าน">ไม่ผ่าน</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-center font-bold">
                        <span className={overall === 'ผ่าน' ? 'text-emerald-600' : 'text-rose-600'}>{overall}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
