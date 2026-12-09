'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { computeSubjectResult, SubjectConfig, SubjectScoreInput } from '@/lib/pp56-calc';

interface StudentBasic {
  id: string;
  roll_no: number;
  student_code: string;
  prefix: string;
  first_name: string;
  last_name: string;
}

interface Props {
  schoolId: string;
  classroomId: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

export default function ScoresTab({ schoolId, classroomId, notify }: Props) {
  const [subjects, setSubjects] = useState<SubjectConfig[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [activeSubject, setActiveSubject] = useState<SubjectConfig | null>(null);
  const [termTab, setTermTab] = useState<'term1' | 'term2' | 'annual'>('term1');
  const [rows, setRows] = useState<Array<{ student: StudentBasic; input: SubjectScoreInput }>>([]);
  const [saving, setSaving] = useState(false);

  const loadSubjects = useCallback(async () => {
    const res = await fetch(
      `/api/pp56/subjects?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
    );
    const data = await res.json();
    const list: SubjectConfig[] = data.subjects || [];
    setSubjects(list);
    if (list.length > 0 && (!selectedSubjectId || !list.some((s) => s.id === selectedSubjectId))) {
      setSelectedSubjectId(list[0].id);
    }
  }, [schoolId, classroomId, selectedSubjectId]);

  const loadScores = useCallback(async () => {
    if (!selectedSubjectId) return;
    const res = await fetch(
      `/api/pp56/scores?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}&subjectId=${encodeURIComponent(selectedSubjectId)}`
    );
    const data = await res.json();
    setActiveSubject(data.subject || null);
    setRows(
      (data.rows || []).map((r: { student: StudentBasic; input: SubjectScoreInput }) => ({
        student: r.student,
        input: r.input,
      }))
    );
  }, [schoolId, classroomId, selectedSubjectId]);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  useEffect(() => {
    loadScores();
  }, [loadScores]);

  function updateUnitScore(studentId: string, term: 'term1' | 'term2', unitKey: string, value: string) {
    const num = value === '' ? null : Number(value);
    setRows((prev) =>
      prev.map((r) => {
        if (r.student.id !== studentId) return r;
        if (term === 'term1') {
          return {
            ...r,
            input: { ...r.input, term1_unit_scores: { ...r.input.term1_unit_scores, [unitKey]: num } },
          };
        }
        return {
          ...r,
          input: { ...r.input, term2_unit_scores: { ...r.input.term2_unit_scores, [unitKey]: num } },
        };
      })
    );
  }

  function updateField(studentId: string, field: keyof SubjectScoreInput, value: string) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.student.id !== studentId) return r;
        if (field === 'term1_final_score' || field === 'term2_final_score') {
          return { ...r, input: { ...r.input, [field]: value === '' ? null : Number(value) } };
        }
        return { ...r, input: { ...r.input, [field]: value } };
      })
    );
  }

  async function handleSave() {
    if (!selectedSubjectId) return;
    setSaving(true);
    try {
      const entries = rows.map((r) => ({ student_id: r.student.id, ...r.input }));
      const res = await fetch('/api/pp56/scores', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, classroomId, subjectId: selectedSubjectId, entries }),
      });
      if (!res.ok) {
        notify('err', 'บันทึกคะแนนไม่สำเร็จ');
        return;
      }
      notify('ok', `บันทึกคะแนนวิชา ${activeSubject?.subject_name || ''} เรียบร้อยแล้ว`);
      await loadScores();
    } finally {
      setSaving(false);
    }
  }

  const units = termTab === 'term1' ? activeSubject?.term1_units || [] : activeSubject?.term2_units || [];

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs py-3 px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-sm text-slate-900">
            <i className="fa-solid fa-calculator text-blue-600 mr-2" />
            เลือกรายวิชา:
          </span>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs min-w-[280px]"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.subject_code} — {s.subject_name} ({s.subject_type} • {s.ratio_formative}:{s.ratio_final})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
            <button
              onClick={() => setTermTab('term1')}
              className={`px-3 py-1.5 font-medium ${
                termTab === 'term1' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              ภาคเรียนที่ 1
            </button>
            <button
              onClick={() => setTermTab('term2')}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
                termTab === 'term2' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              ภาคเรียนที่ 2
            </button>
            <button
              onClick={() => setTermTab('annual')}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
                termTab === 'annual' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              สรุปรายปี (ภ.1+ภ.2)/2
            </button>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold"
          >
            <i className="fa-solid fa-floppy-disk mr-1" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกคะแนนวิชานี้'}
          </button>
        </div>
      </div>

      {activeSubject && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="bg-slate-50 py-2.5 px-5 border-b border-slate-200 flex flex-wrap gap-5 text-xs text-slate-500">
            <span>
              รหัสวิชา: <strong className="text-slate-900">{activeSubject.subject_code}</strong>
            </span>
            <span>
              ชื่อวิชา: <strong className="text-slate-900">{activeSubject.subject_name}</strong>
            </span>
            <span>
              เวลาเรียน:{' '}
              <strong className="text-slate-900">
                {activeSubject.hours_per_year} ชม./ปี ({activeSubject.credits} หน่วยกิต)
              </strong>
            </span>
            <span>
              อัตราส่วนคะแนน:{' '}
              <strong className="text-blue-600">
                {activeSubject.ratio_formative} : {activeSubject.ratio_final}
              </strong>
            </span>
          </div>

          <div className="overflow-x-auto table-scroll">
            {termTab !== 'annual' ? (
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="border border-slate-200 px-2 py-2 text-center">เลขที่</th>
                    <th className="border border-slate-200 px-3 py-2 text-left min-w-[170px]">ชื่อ - สกุล</th>
                    {units.map((u, idx) => (
                      <th key={u.key} className="border border-slate-200 px-2 py-2 text-center min-w-[82px]">
                        <div>หน่วย {idx + 1}</div>
                        <div className="text-slate-500 font-normal">เต็ม {u.maxScore}</div>
                      </th>
                    ))}
                    <th className="border border-slate-200 px-2 py-2 text-center bg-slate-100">
                      <div>รวมดิบ</div>
                      <div className="font-normal">เต็ม {units.reduce((a, b) => a + b.maxScore, 0)}</div>
                    </th>
                    <th className="border border-slate-200 px-2 py-2 text-center bg-blue-50 text-blue-700">
                      <div>ระหว่างเรียน</div>
                      <div className="font-normal">เทียบเต็ม {activeSubject.ratio_formative}</div>
                    </th>
                    <th className="border border-slate-200 px-2 py-2 text-center bg-amber-50 text-amber-700 min-w-[84px]">
                      <div>ปลายภาค</div>
                      <div className="font-normal">เต็ม {activeSubject.ratio_final}</div>
                    </th>
                    <th className="border border-slate-200 px-2 py-2 text-center bg-emerald-50 text-emerald-700">รวม 100</th>
                    <th className="border border-slate-200 px-3 py-2 text-center bg-emerald-50 text-emerald-700 font-bold">ระดับผลการเรียน</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ student, input }) => {
                    const comp = computeSubjectResult(activeSubject, input);
                    const unitScores = termTab === 'term1' ? input.term1_unit_scores : input.term2_unit_scores;
                    const finalScore = termTab === 'term1' ? input.term1_final_score : input.term2_final_score;
                    const rawSum = termTab === 'term1' ? comp.term1RawSum : comp.term2RawSum;
                    const scaled = termTab === 'term1' ? comp.term1FormativeScaled : comp.term2FormativeScaled;
                    const total = termTab === 'term1' ? comp.term1Total : comp.term2Total;
                    const grade = termTab === 'term1' ? comp.term1Grade : comp.term2Grade;

                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="border border-slate-200 px-2 py-1.5 text-center font-semibold">{student.roll_no}</td>
                        <td className="border border-slate-200 px-3 py-1.5 font-semibold whitespace-nowrap">
                          {student.prefix}{student.first_name} {student.last_name}
                        </td>
                        {units.map((u) => (
                          <td key={u.key} className="border border-slate-200 px-1.5 py-1 text-center">
                            <input
                              type="number"
                              min={0}
                              max={u.maxScore}
                              step="0.5"
                              value={unitScores[u.key] ?? ''}
                              onChange={(e) => updateUnitScore(student.id, termTab, u.key, e.target.value)}
                              className="w-[68px] rounded border border-slate-200 py-1 px-1.5 text-center mx-auto"
                            />
                          </td>
                        ))}
                        <td className="border border-slate-200 px-2 py-1 text-center font-mono bg-slate-50">{rawSum ?? '-'}</td>
                        <td className="border border-slate-200 px-2 py-1 text-center font-bold text-blue-600">{scaled ?? '-'}</td>
                        <td className="border border-slate-200 px-1.5 py-1 text-center">
                          <input
                            type="number"
                            min={0}
                            max={activeSubject.ratio_final}
                            step="0.5"
                            value={finalScore ?? ''}
                            onChange={(e) =>
                              updateField(
                                student.id,
                                termTab === 'term1' ? 'term1_final_score' : 'term2_final_score',
                                e.target.value
                              )
                            }
                            className="w-[68px] rounded border border-slate-200 py-1 px-1.5 text-center mx-auto"
                          />
                        </td>
                        <td className="border border-slate-200 px-2 py-1 text-center font-bold">{total ?? '-'}</td>
                        <td className="border border-slate-200 px-3 py-1 text-center font-bold text-emerald-600 text-sm">{grade ?? '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="border border-slate-200 px-3 py-2 text-center">เลขที่</th>
                    <th className="border border-slate-200 px-3 py-2 text-left">ชื่อ - สกุล</th>
                    <th className="border border-slate-200 px-3 py-2 text-center bg-blue-50 text-blue-700">ภ.1 รวม (100)</th>
                    <th className="border border-slate-200 px-3 py-2 text-center bg-blue-50 text-blue-700">ภ.1 เกรด</th>
                    <th className="border border-slate-200 px-3 py-2 text-center bg-sky-50 text-sky-700">ภ.2 รวม (100)</th>
                    <th className="border border-slate-200 px-3 py-2 text-center bg-sky-50 text-sky-700">ภ.2 เกรด</th>
                    <th className="border border-slate-200 px-3 py-2 text-center bg-emerald-50 text-emerald-700 font-bold">เฉลี่ยรายปี (หาร 2)</th>
                    <th className="border border-slate-200 px-3 py-2 text-center bg-emerald-50 text-emerald-700 font-bold">ระดับผลการเรียน</th>
                    <th className="border border-slate-200 px-3 py-2 text-center">สถานะพิเศษ (ร./มส.)</th>
                    <th className="border border-slate-200 px-3 py-2 text-center">เกรดแก้ไข (ถ้ามี)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ student, input }) => {
                    const comp = computeSubjectResult(activeSubject, input);
                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="border border-slate-200 px-3 py-2 text-center font-semibold">{student.roll_no}</td>
                        <td className="border border-slate-200 px-3 py-2 font-semibold">
                          {student.prefix}{student.first_name} {student.last_name}
                        </td>
                        <td className="border border-slate-200 px-3 py-2 text-center">{comp.term1Total ?? '-'}</td>
                        <td className="border border-slate-200 px-3 py-2 text-center font-semibold">{comp.term1Grade ?? '-'}</td>
                        <td className="border border-slate-200 px-3 py-2 text-center">{comp.term2Total ?? '-'}</td>
                        <td className="border border-slate-200 px-3 py-2 text-center font-semibold">{comp.term2Grade ?? '-'}</td>
                        <td className="border border-slate-200 px-3 py-2 text-center font-bold text-emerald-600">{comp.annualTotal ?? '-'}</td>
                        <td className="border border-slate-200 px-3 py-2 text-center font-bold text-emerald-600 text-sm">
                          {comp.finalDisplayGrade || '-'}
                        </td>
                        <td className="border border-slate-200 px-2 py-1 text-center">
                          <select
                            value={input.special_status || ''}
                            onChange={(e) => updateField(student.id, 'special_status', e.target.value)}
                            className="w-[90px] rounded border border-slate-200 bg-white py-1 px-2 text-xs mx-auto"
                          >
                            <option value="">ปกติ</option>
                            <option value="ร.">ร.</option>
                            <option value="มส.">มส.</option>
                          </select>
                        </td>
                        <td className="border border-slate-200 px-2 py-1 text-center">
                          <input
                            type="text"
                            value={input.remedial_grade || ''}
                            onChange={(e) => updateField(student.id, 'remedial_grade', e.target.value)}
                            placeholder="เช่น 1"
                            className="w-[72px] rounded border border-slate-200 py-1 px-1.5 text-center mx-auto"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
