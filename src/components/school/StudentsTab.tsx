'use client';

import React, { useCallback, useEffect, useState } from 'react';

interface Student {
  id: string;
  roll_no: number;
  student_code: string;
  national_id: string;
  gender: 'ช' | 'ญ';
  prefix: string;
  first_name: string;
  last_name: string;
  birth_date: string;
  age?: { years: number | null; months: number | null; label: string };
  house_no: string;
  moo: string;
  road: string;
  subdistrict: string;
  district: string;
  province: string;
  postal_code: string;
  father_prefix: string;
  father_first_name: string;
  father_last_name: string;
  mother_prefix: string;
  mother_first_name: string;
  mother_last_name: string;
  guardian_prefix: string;
  guardian_first_name: string;
  guardian_last_name: string;
  guardian_relation: string;
  guardian_phone: string;
  enrollment_status: string;
}

interface Props {
  schoolId: string;
  classroomId: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

const EMPTY_STUDENT = {
  roll_no: 1,
  student_code: '',
  national_id: '',
  gender: 'ช' as 'ช' | 'ญ',
  prefix: 'เด็กชาย',
  first_name: '',
  last_name: '',
  birth_date: '',
  house_no: '',
  moo: '',
  road: '-',
  subdistrict: '',
  district: '',
  province: '',
  postal_code: '',
  father_prefix: 'นาย',
  father_first_name: '',
  father_last_name: '',
  mother_prefix: 'นาง',
  mother_first_name: '',
  mother_last_name: '',
  guardian_prefix: 'นาง',
  guardian_first_name: '',
  guardian_last_name: '',
  guardian_relation: 'มารดา',
  guardian_phone: '',
  enrollment_status: 'normal',
};

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none';

export default function StudentsTab({ schoolId, classroomId, notify }: Props) {
  const [students, setStudents] = useState<Student[]>([]);
  const [viewMode, setViewMode] = useState<'nr2' | 'nr3' | 'nr4'>('nr2');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_STUDENT);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/pp56/students?schoolId=${encodeURIComponent(schoolId)}&classroomId=${encodeURIComponent(classroomId)}`
    );
    const data = await res.json();
    setStudents(data.students || []);
  }, [schoolId, classroomId]);

  useEffect(() => {
    load();
  }, [load]);

  function openAdd() {
    setEditingId(null);
    setForm({ ...EMPTY_STUDENT, roll_no: students.length + 1 });
    setModalOpen(true);
  }

  function openEdit(s: Student) {
    setEditingId(s.id);
    setForm({
      roll_no: s.roll_no,
      student_code: s.student_code,
      national_id: s.national_id,
      gender: s.gender,
      prefix: s.prefix,
      first_name: s.first_name,
      last_name: s.last_name,
      birth_date: s.birth_date,
      house_no: s.house_no,
      moo: s.moo,
      road: s.road,
      subdistrict: s.subdistrict,
      district: s.district,
      province: s.province,
      postal_code: s.postal_code,
      father_prefix: s.father_prefix,
      father_first_name: s.father_first_name,
      father_last_name: s.father_last_name,
      mother_prefix: s.mother_prefix,
      mother_first_name: s.mother_first_name,
      mother_last_name: s.mother_last_name,
      guardian_prefix: s.guardian_prefix,
      guardian_first_name: s.guardian_first_name,
      guardian_last_name: s.guardian_last_name,
      guardian_relation: s.guardian_relation,
      guardian_phone: s.guardian_phone,
      enrollment_status: s.enrollment_status,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const method = editingId ? 'PUT' : 'POST';
    const payload = editingId
      ? { schoolId, id: editingId, ...form }
      : { schoolId, classroomId, ...form };
    const res = await fetch('/api/pp56/students', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'บันทึกข้อมูลนักเรียนไม่สำเร็จ');
      return;
    }
    notify('ok', editingId ? 'อัปเดตข้อมูลนักเรียนแล้ว' : 'เพิ่มนักเรียนใหม่เรียบร้อยแล้ว');
    setModalOpen(false);
    await load();
  }

  async function handleDelete(s: Student) {
    if (!window.confirm(`ต้องการลบข้อมูลของ ${s.prefix}${s.first_name} ${s.last_name}?`)) return;
    const res = await fetch(
      `/api/pp56/students?schoolId=${encodeURIComponent(schoolId)}&id=${encodeURIComponent(s.id)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      notify('ok', 'ลบข้อมูลนักเรียนเรียบร้อยแล้ว');
      await load();
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="py-3.5 px-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div>
          <h5 className="font-bold text-base text-slate-900">
            <i className="fa-solid fa-users text-blue-600 mr-2" />
            ทะเบียนข้อมูลนักเรียน ({students.length} คน)
          </h5>
          <div className="text-xs text-slate-500 mt-1">
            ตรงตามแบบ นร.1 – นร.4 พร้อมคำนวณอายุ (ปี/เดือน) ณ วันเปิดเรียนอัตโนมัติ
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
            <button
              onClick={() => setViewMode('nr2')}
              className={`px-3 py-1.5 font-medium ${
                viewMode === 'nr2' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              นร.2 ข้อมูลนักเรียน
            </button>
            <button
              onClick={() => setViewMode('nr3')}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
                viewMode === 'nr3' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              นร.3 บิดา-มารดา
            </button>
            <button
              onClick={() => setViewMode('nr4')}
              className={`px-3 py-1.5 font-medium border-l border-slate-200 ${
                viewMode === 'nr4' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              นร.4 ผู้ปกครอง
            </button>
          </div>
          <button
            onClick={openAdd}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold"
          >
            <i className="fa-solid fa-user-plus mr-1.5" />
            เพิ่มนักเรียน
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
              <th className="px-3 py-3 text-center">เลขที่</th>
              <th className="px-3 py-3">รหัส</th>
              <th className="px-3 py-3">เลข ปชช.</th>
              <th className="px-3 py-3">ชื่อ - สกุล</th>
              {viewMode === 'nr2' && (
                <>
                  <th className="px-3 py-3">วันเกิด</th>
                  <th className="px-3 py-3 text-center">อายุ (ปี/ด.)</th>
                  <th className="px-3 py-3">ที่อยู่ปัจจุบัน</th>
                </>
              )}
              {viewMode === 'nr3' && (
                <>
                  <th className="px-3 py-3">ชื่อ-สกุล บิดา</th>
                  <th className="px-3 py-3">ชื่อ-สกุล มารดา</th>
                </>
              )}
              {viewMode === 'nr4' && (
                <>
                  <th className="px-3 py-3">ชื่อ-สกุล ผู้ปกครอง</th>
                  <th className="px-3 py-3">ความเกี่ยวข้อง</th>
                  <th className="px-3 py-3">หมายเลขโทรศัพท์</th>
                </>
              )}
              <th className="px-3 py-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-slate-500 text-xs">
                  ยังไม่มีรายชื่อนักเรียนในห้องนี้
                </td>
              </tr>
            ) : (
              students.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2 text-center font-semibold">{s.roll_no}</td>
                  <td className="px-3 py-2 font-mono">{s.student_code}</td>
                  <td className="px-3 py-2 font-mono text-slate-500">{s.national_id}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">
                    {s.prefix}{s.first_name} {s.last_name}
                  </td>
                  {viewMode === 'nr2' && (
                    <>
                      <td className="px-3 py-2">{s.birth_date || '-'}</td>
                      <td className="px-3 py-2 text-center font-bold text-blue-600">
                        {s.age?.label || '-'}
                      </td>
                      <td className="px-3 py-2 text-slate-500 text-xs">
                        {s.house_no} หมู่ {s.moo} ต.{s.subdistrict} อ.{s.district} จ.{s.province} {s.postal_code}
                      </td>
                    </>
                  )}
                  {viewMode === 'nr3' && (
                    <>
                      <td className="px-3 py-2">
                        {s.father_prefix}{s.father_first_name} {s.father_last_name}
                      </td>
                      <td className="px-3 py-2">
                        {s.mother_prefix}{s.mother_first_name} {s.mother_last_name}
                      </td>
                    </>
                  )}
                  {viewMode === 'nr4' && (
                    <>
                      <td className="px-3 py-2">
                        {s.guardian_prefix}{s.guardian_first_name} {s.guardian_last_name}
                      </td>
                      <td className="px-3 py-2">{s.guardian_relation}</td>
                      <td className="px-3 py-2 font-mono">{s.guardian_phone || '-'}</td>
                    </>
                  )}
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      <button
                        onClick={() => openEdit(s)}
                        className="rounded-lg border border-slate-200 hover:bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                      >
                        <i className="fa-solid fa-pen-to-square mr-1" /> แก้ไข
                      </button>
                      <button
                        onClick={() => handleDelete(s)}
                        className="rounded-lg border border-rose-200 hover:bg-rose-50 px-2.5 py-1 text-xs text-rose-600"
                      >
                        <i className="fa-solid fa-trash-can mr-1" /> ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Student Dialog */}
      {modalOpen && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-3xl">
            <div className="bg-slate-50 py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <h5 className="font-bold text-base text-slate-900">
                <i className="fa-solid fa-user-plus text-blue-600 mr-2" />
                {editingId ? 'แก้ไขข้อมูลนักเรียน (นร.1)' : 'เพิ่มนักเรียนใหม่ (นร.1)'}
              </h5>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-col overflow-hidden">
              <div className="pp-modal-body p-5 text-sm space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">เลขที่ *</label>
                    <input
                      type="number"
                      required
                      className={inputCls}
                      value={form.roll_no}
                      onChange={(e) => setForm({ ...form, roll_no: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสนักเรียน *</label>
                    <input
                      type="text"
                      required
                      className={inputCls}
                      value={form.student_code}
                      onChange={(e) => setForm({ ...form, student_code: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">เลขประจำตัวประชาชน 13 หลัก</label>
                    <input
                      type="text"
                      className={`${inputCls} font-mono`}
                      value={form.national_id}
                      onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">เพศ</label>
                    <select
                      className={inputCls}
                      value={form.gender}
                      onChange={(e) => {
                        const g = e.target.value === 'ญ' ? 'ญ' : 'ช';
                        setForm({ ...form, gender: g, prefix: g === 'ญ' ? 'เด็กหญิง' : 'เด็กชาย' });
                      }}
                    >
                      <option value="ช">ชาย (ช)</option>
                      <option value="ญ">หญิง (ญ)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">คำนำหน้า</label>
                    <input
                      type="text"
                      className={inputCls}
                      value={form.prefix}
                      onChange={(e) => setForm({ ...form, prefix: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อ *</label>
                    <input
                      type="text"
                      required
                      className={inputCls}
                      value={form.first_name}
                      onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">นามสกุล *</label>
                    <input
                      type="text"
                      required
                      className={inputCls}
                      value={form.last_name}
                      onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">วันเกิด (วว/ดด/พ.ศ. เช่น 30/07/2557)</label>
                    <input
                      type="text"
                      className={inputCls}
                      value={form.birth_date}
                      onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
                      placeholder="DD/MM/YYYY"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">สถานะในบัญชี (ปพ.5)</label>
                    <select
                      className={inputCls}
                      value={form.enrollment_status}
                      onChange={(e) => setForm({ ...form, enrollment_status: e.target.value })}
                    >
                      <option value="normal">ปกติ (ในบัญชี / เลื่อนชั้น)</option>
                      <option value="transferred_in">ย้ายเข้าระหว่างปี</option>
                      <option value="transferred_out">ย้ายออกระหว่างปี</option>
                      <option value="repeat">ซ้ำชั้น</option>
                    </select>
                  </div>
                </div>

                <hr className="border-slate-200" />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">เลขที่บ้าน</label>
                    <input type="text" className={inputCls} value={form.house_no} onChange={(e) => setForm({ ...form, house_no: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">หมู่</label>
                    <input type="text" className={inputCls} value={form.moo} onChange={(e) => setForm({ ...form, moo: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ตำบล</label>
                    <input type="text" className={inputCls} value={form.subdistrict} onChange={(e) => setForm({ ...form, subdistrict: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">อำเภอ</label>
                    <input type="text" className={inputCls} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">จังหวัด</label>
                    <input type="text" className={inputCls} value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสไปรษณีย์</label>
                    <input type="text" className={inputCls} value={form.postal_code} onChange={(e) => setForm({ ...form, postal_code: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">เบอร์โทรผู้ปกครอง</label>
                    <input type="text" className={inputCls} value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} />
                  </div>
                </div>

                <hr className="border-slate-200" />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">บิดา</label>
                    <input type="text" className={`${inputCls} mb-2`} value={form.father_first_name} onChange={(e) => setForm({ ...form, father_first_name: e.target.value })} placeholder="ชื่อบิดา" />
                    <input type="text" className={inputCls} value={form.father_last_name} onChange={(e) => setForm({ ...form, father_last_name: e.target.value })} placeholder="นามสกุลบิดา" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">มารดา</label>
                    <input type="text" className={`${inputCls} mb-2`} value={form.mother_first_name} onChange={(e) => setForm({ ...form, mother_first_name: e.target.value })} placeholder="ชื่อมารดา" />
                    <input type="text" className={inputCls} value={form.mother_last_name} onChange={(e) => setForm({ ...form, mother_last_name: e.target.value })} placeholder="นามสกุลมารดา" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ผู้ปกครอง ({form.guardian_relation})</label>
                    <input type="text" className={`${inputCls} mb-2`} value={form.guardian_first_name} onChange={(e) => setForm({ ...form, guardian_first_name: e.target.value })} placeholder="ชื่อผู้ปกครอง" />
                    <input type="text" className={inputCls} value={form.guardian_last_name} onChange={(e) => setForm({ ...form, guardian_last_name: e.target.value })} placeholder="นามสกุลผู้ปกครอง" />
                  </div>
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
                  <i className="fa-solid fa-floppy-disk mr-1.5" />
                  บันทึกข้อมูลนักเรียน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
