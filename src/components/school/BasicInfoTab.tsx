'use client';

import React, { useEffect, useState } from 'react';

interface Props {
  schoolId: string;
  profile: Record<string, string>;
  classroom: Record<string, string>;
  onSaved: () => Promise<void>;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

const GRADE_OPTIONS = [
  'ประถมศึกษาปีที่ 1',
  'ประถมศึกษาปีที่ 2',
  'ประถมศึกษาปีที่ 3',
  'ประถมศึกษาปีที่ 4',
  'ประถมศึกษาปีที่ 5',
  'ประถมศึกษาปีที่ 6',
];

const THAI_MONTH_NAMES = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15';

export default function BasicInfoTab({ schoolId, profile, classroom, onSaved, notify }: Props) {
  const [pForm, setPForm] = useState(profile);
  const [cForm, setCForm] = useState(classroom);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPForm(profile || {});
    setCForm(classroom || {});
  }, [profile, classroom]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/pp56/classrooms', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, ...cForm, profile: pForm }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'บันทึกไม่สำเร็จ');
        return;
      }
      notify('ok', 'บันทึกข้อมูลพื้นฐานสถานศึกษาและข้อมูลประจำชั้นเรียบร้อยแล้ว');
      await onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="py-3.5 px-5 border-b border-slate-100">
          <h5 className="font-bold text-base text-slate-900">
            <i className="fa-solid fa-school text-blue-600 mr-2" />
            ข้อมูลพื้นฐานสถานศึกษา (เชื่อมโยงหน้าปก ปพ.5 และ ปพ.6)
          </h5>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">ชื่อโรงเรียน</label>
              <input
                type="text"
                className={inputCls}
                value={pForm.school_name || ''}
                onChange={(e) => setPForm({ ...pForm, school_name: e.target.value })}
              />
            </div>
            <div className="md:col-span-8">
              <label className="block text-xs font-semibold text-slate-600 mb-1">สังกัด (สพป./สพม./อปท.)</label>
              <input
                type="text"
                className={inputCls}
                value={pForm.affiliation || ''}
                onChange={(e) => setPForm({ ...pForm, affiliation: e.target.value })}
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">ตำบล/แขวง</label>
              <input
                type="text"
                className={inputCls}
                value={pForm.subdistrict || ''}
                onChange={(e) => setPForm({ ...pForm, subdistrict: e.target.value })}
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">อำเภอ/เขต</label>
              <input
                type="text"
                className={inputCls}
                value={pForm.district || ''}
                onChange={(e) => setPForm({ ...pForm, district: e.target.value })}
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">จังหวัด</label>
              <input
                type="text"
                className={inputCls}
                value={pForm.province || ''}
                onChange={(e) => setPForm({ ...pForm, province: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="py-3.5 px-5 border-b border-slate-100">
          <h5 className="font-bold text-base text-slate-900">
            <i className="fa-solid fa-signature text-blue-600 mr-2" />
            ข้อมูลประจำชั้นเรียน และผู้ลงนามอนุมัติผลการเรียน
          </h5>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">ปีการศึกษา (พ.ศ.)</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.academic_year || ''}
                onChange={(e) => setCForm({ ...cForm, academic_year: e.target.value })}
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">ระดับชั้น</label>
              <select
                className={inputCls}
                value={cForm.grade_level || 'ประถมศึกษาปีที่ 6'}
                onChange={(e) => setCForm({ ...cForm, grade_level: e.target.value })}
              >
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">ห้อง</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.room_name || ''}
                onChange={(e) => setCForm({ ...cForm, room_name: e.target.value })}
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">วันเปิดเรียน (ใช้นับอายุ)</label>
              <input
                type="date"
                className={inputCls}
                value={cForm.school_open_date || ''}
                onChange={(e) => setCForm({ ...cForm, school_open_date: e.target.value })}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">วันที่อนุมัติผล</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.approval_day || ''}
                onChange={(e) => setCForm({ ...cForm, approval_day: e.target.value })}
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">เดือนที่อนุมัติ</label>
              <select
                className={inputCls}
                value={cForm.approval_month || 'มีนาคม'}
                onChange={(e) => setCForm({ ...cForm, approval_month: e.target.value })}
              >
                {THAI_MONTH_NAMES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">พ.ศ. ที่อนุมัติ</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.approval_year || ''}
                onChange={(e) => setCForm({ ...cForm, approval_year: e.target.value })}
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-600 mb-1">ชื่อชุมนุมประจำห้อง</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.club_default_name || ''}
                onChange={(e) => setCForm({ ...cForm, club_default_name: e.target.value })}
              />
            </div>
          </div>

          <hr className="my-5 border-slate-200" />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">ครูประจำชั้น (คนที่ 1)</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.homeroom_teacher_1_name || ''}
                onChange={(e) => setCForm({ ...cForm, homeroom_teacher_1_name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">ตำแหน่งครูประจำชั้น</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.homeroom_teacher_1_pos || ''}
                onChange={(e) => setCForm({ ...cForm, homeroom_teacher_1_pos: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">หัวหน้าฝ่ายวิชาการ</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.head_academic_name || ''}
                onChange={(e) => setCForm({ ...cForm, head_academic_name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">ตำแหน่งหัวหน้าฝ่ายวิชาการ</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.head_academic_position || ''}
                onChange={(e) => setCForm({ ...cForm, head_academic_position: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">ผู้อำนวยการโรงเรียน</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.director_name || ''}
                onChange={(e) => setCForm({ ...cForm, director_name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">ตำแหน่ง / รักษาการ (ถ้ามี)</label>
              <input
                type="text"
                className={inputCls}
                value={cForm.director_acting_note || cForm.director_position || ''}
                onChange={(e) => setCForm({ ...cForm, director_acting_note: e.target.value })}
              />
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 text-sm font-semibold shadow-xs"
            >
              <i className="fa-solid fa-floppy-disk mr-2" />
              {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลพื้นฐาน'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
