'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { LEARNING_AREAS, SubjectConfig } from '@/lib/pp56-calc';

interface Props {
  schoolId: string;
  classroomId: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none';

export default function SubjectsTab({ schoolId, classroomId, notify }: Props) {
  const [subjects, setSubjects] = useState<SubjectConfig[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectConfig | null>(null);
  const [form, setForm] = useState({
    subject_code: '',
    subject_name: '',
    learning_area: LEARNING_AREAS[0] as string,
    hours_per_year: 40,
    subject_type: 'เพิ่มเติม' as 'พื้นฐาน' | 'เพิ่มเติม',
    ratio_formative: 70,
    ratio_final: 30,
    teacher_name: '',
  });

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/pp56/subjects?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
    );
    const data = await res.json();
    setSubjects(data.subjects || []);
  }, [schoolId, classroomId]);

  useEffect(() => {
    load();
  }, [load]);

  function openNew() {
    setEditing(null);
    setForm({
      subject_code: '',
      subject_name: '',
      learning_area: LEARNING_AREAS[0],
      hours_per_year: 40,
      subject_type: 'เพิ่มเติม',
      ratio_formative: 70,
      ratio_final: 30,
      teacher_name: '',
    });
    setModalOpen(true);
  }

  function openEdit(s: SubjectConfig) {
    setEditing(s);
    setForm({
      subject_code: s.subject_code,
      subject_name: s.subject_name,
      learning_area: s.learning_area,
      hours_per_year: s.hours_per_year,
      subject_type: s.subject_type,
      ratio_formative: s.ratio_formative,
      ratio_final: s.ratio_final,
      teacher_name: s.teacher_name || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const method = editing ? 'PUT' : 'POST';
    const payload = editing
      ? { schoolId, id: editing.id, ...form, credits: form.hours_per_year / 40 }
      : { schoolId, classroomId, ...form };
    const res = await fetch('/api/pp56/subjects', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'บันทึกไม่สำเร็จ');
      return;
    }
    notify('ok', editing ? 'อัปเดตรายวิชาแล้ว' : 'เพิ่มรายวิชาเรียบร้อย');
    setModalOpen(false);
    await load();
  }

  async function handleDelete(s: SubjectConfig) {
    if (!window.confirm(`ยืนยันการลบรายวิชา ${s.subject_code} ${s.subject_name}?`)) return;
    const res = await fetch(
      `/api/pp56/subjects?schoolId=${encodeURIComponent(schoolId)}&id=${encodeURIComponent(s.id)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      notify('ok', 'ลบรายวิชาแล้ว');
      await load();
    }
  }

  const basicCredits = subjects.filter((s) => s.subject_type === 'พื้นฐาน').reduce((a, b) => a + b.credits, 0);
  const extraCredits = subjects.filter((s) => s.subject_type === 'เพิ่มเติม').reduce((a, b) => a + b.credits, 0);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="py-3.5 px-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h5 className="font-bold text-base text-slate-900">
            <i className="fa-solid fa-book-open text-blue-600 mr-2" />
            โครงสร้างและกำหนดรายวิชา
          </h5>
          <div className="text-xs text-slate-500 mt-1">
            รายวิชาพื้นฐานรวม <strong className="text-blue-600">{basicCredits} หน่วยกิต</strong> • รายวิชาเพิ่มเติม{' '}
            <strong className="text-emerald-600">{extraCredits} หน่วยกิต</strong>
          </div>
        </div>
        <button onClick={openNew} className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold">
          <i className="fa-solid fa-plus mr-1.5" />
          เพิ่มรายวิชา (พื้นฐาน/เพิ่มเติม)
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
              <th className="px-3 py-3 text-center">ที่</th>
              <th className="px-3 py-3">รหัสวิชา</th>
              <th className="px-3 py-3">ชื่อวิชา</th>
              <th className="px-3 py-3">กลุ่มสาระการเรียนรู้</th>
              <th className="px-3 py-3 text-center">ชั่วโมง/ปี</th>
              <th className="px-3 py-3 text-center">ประเภท</th>
              <th className="px-3 py-3 text-center">หน่วยกิต</th>
              <th className="px-3 py-3 text-center">อัตราส่วน</th>
              <th className="px-3 py-3">ครูผู้สอน</th>
              <th className="px-3 py-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {subjects.map((s, idx) => (
              <tr key={s.id} className="hover:bg-slate-50/70">
                <td className="px-3 py-2 text-center">{idx + 1}</td>
                <td className="px-3 py-2 font-mono font-semibold">{s.subject_code}</td>
                <td className="px-3 py-2 font-semibold text-slate-900">{s.subject_name}</td>
                <td className="px-3 py-2 text-slate-500">{s.learning_area}</td>
                <td className="px-3 py-2 text-center">{s.hours_per_year}</td>
                <td className="px-3 py-2 text-center">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      s.subject_type === 'พื้นฐาน'
                        ? 'bg-blue-50 text-blue-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {s.subject_type}
                  </span>
                </td>
                <td className="px-3 py-2 text-center font-bold">{s.credits}</td>
                <td className="px-3 py-2 text-center font-mono">
                  {s.ratio_formative} : {s.ratio_final}
                </td>
                <td className="px-3 py-2 text-slate-500">{s.teacher_name || '-'}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <div className="inline-flex gap-1.5">
                    <button onClick={() => openEdit(s)} className="rounded-lg border border-slate-200 hover:bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                      <i className="fa-solid fa-pen-to-square mr-1" /> แก้ไข
                    </button>
                    <button onClick={() => handleDelete(s)} className="rounded-lg border border-rose-200 hover:bg-rose-50 px-2.5 py-1 text-xs text-rose-600">
                      <i className="fa-solid fa-trash-can mr-1" /> ลบ
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-lg">
            <div className="bg-slate-50 py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <h5 className="font-bold text-base text-slate-900">
                <i className="fa-solid fa-book text-blue-600 mr-2" />
                {editing ? 'แก้ไขรายวิชา' : 'เพิ่มรายวิชาใหม่'}
              </h5>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="p-5 text-sm flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสวิชา *</label>
                    <input
                      type="text"
                      required
                      className={inputCls}
                      value={form.subject_code}
                      onChange={(e) => setForm({ ...form, subject_code: e.target.value })}
                      placeholder="เช่น ง16201"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ประเภทวิชา</label>
                    <select
                      className={inputCls}
                      value={form.subject_type}
                      onChange={(e) => setForm({ ...form, subject_type: e.target.value as 'พื้นฐาน' | 'เพิ่มเติม' })}
                    >
                      <option value="พื้นฐาน">พื้นฐาน</option>
                      <option value="เพิ่มเติม">เพิ่มเติม</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อวิชา *</label>
                  <input
                    type="text"
                    required
                    className={inputCls}
                    value={form.subject_name}
                    onChange={(e) => setForm({ ...form, subject_name: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">กลุ่มสาระการเรียนรู้</label>
                  <select
                    className={inputCls}
                    value={form.learning_area}
                    onChange={(e) => setForm({ ...form, learning_area: e.target.value })}
                  >
                    {LEARNING_AREAS.map((area) => (
                      <option key={area} value={area}>{area}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ชั่วโมง/ปี</label>
                    <input
                      type="number"
                      required
                      min={10}
                      step={10}
                      className={inputCls}
                      value={form.hours_per_year}
                      onChange={(e) => setForm({ ...form, hours_per_year: Number(e.target.value) })}
                    />
                    <div className="text-slate-500 text-xs mt-1">หน่วยกิต: {form.hours_per_year / 40}</div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ระหว่างเรียน</label>
                    <input
                      type="number"
                      min={10}
                      max={90}
                      className={inputCls}
                      value={form.ratio_formative}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setForm({ ...form, ratio_formative: val, ratio_final: 100 - val });
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ปลายภาค</label>
                    <input
                      type="number"
                      readOnly
                      className={`${inputCls} bg-slate-50`}
                      value={form.ratio_final}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ครูผู้สอน</label>
                  <input
                    type="text"
                    className={inputCls}
                    value={form.teacher_name}
                    onChange={(e) => setForm({ ...form, teacher_name: e.target.value })}
                  />
                </div>
              </div>

              <div className="bg-slate-50 py-3 px-5 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  ยกเลิก
                </button>
                <button type="submit" className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold">
                  บันทึกรายวิชา
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
