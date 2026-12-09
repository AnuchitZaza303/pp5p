'use client';

import React, { useCallback, useEffect, useState } from 'react';

interface SchoolUser {
  id: string;
  username: string;
  full_name: string;
  email: string;
  role: 'school_admin' | 'academic' | 'teacher';
  position: string;
  is_active: number;
  created_at: string;
}

interface Props {
  schoolId: string;
  currentUserId: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
}

const ROLE_LABELS: Record<string, { label: string; cls: string }> = {
  school_admin: { label: 'แอดมินโรงเรียน', cls: 'bg-blue-50 text-blue-700' },
  academic: { label: 'ฝ่ายวิชาการ', cls: 'bg-emerald-50 text-emerald-700' },
  teacher: { label: 'ครูประจำชั้น/ผู้สอน', cls: 'bg-sky-50 text-sky-700' },
};

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none';

export default function SchoolUsersTab({ schoolId, currentUserId, notify }: Props) {
  const [users, setUsers] = useState<SchoolUser[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolUser | null>(null);
  const [form, setForm] = useState({
    username: '',
    password: '',
    full_name: '',
    email: '',
    role: 'teacher' as 'school_admin' | 'academic' | 'teacher',
    position: 'ครูประจำชั้น',
    is_active: true,
  });

  const load = useCallback(async () => {
    const res = await fetch(`/api/school/users?schoolId=${encodeURIComponent(schoolId)}`);
    const data = await res.json();
    setUsers(data.users || []);
  }, [schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  function openNew() {
    setEditing(null);
    setForm({
      username: '',
      password: '',
      full_name: '',
      email: '',
      role: 'teacher',
      position: 'ครูประจำชั้น',
      is_active: true,
    });
    setModalOpen(true);
  }

  function openEdit(u: SchoolUser) {
    setEditing(u);
    setForm({
      username: u.username,
      password: '',
      full_name: u.full_name,
      email: u.email,
      role: u.role,
      position: u.position,
      is_active: Boolean(u.is_active),
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const url = editing ? `/api/school/users/${editing.id}` : '/api/school/users';
    const method = editing ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schoolId, ...form }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'บันทึกบัญชีผู้ใช้ไม่สำเร็จ');
      return;
    }
    notify('ok', editing ? 'อัปเดตบัญชีผู้ใช้แล้ว' : 'สร้างบัญชีผู้ใช้ใหม่ภายในโรงเรียนเรียบร้อย');
    setModalOpen(false);
    await load();
  }

  async function handleDelete(u: SchoolUser) {
    if (!window.confirm(`ต้องการลบบัญชี "${u.full_name}" (${u.username}) ออกจากโรงเรียน?`)) return;
    const res = await fetch(
      `/api/school/users/${u.id}?schoolId=${encodeURIComponent(schoolId)}`,
      { method: 'DELETE' }
    );
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'ลบบัญชีไม่สำเร็จ');
      return;
    }
    notify('ok', 'ลบบัญชีผู้ใช้แล้ว');
    await load();
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="py-3.5 px-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h5 className="font-bold text-base text-slate-900">
            <i className="fa-solid fa-user-gear text-blue-600 mr-2" />
            จัดการบัญชีผู้ใช้งานภายในโรงเรียน ({users.length} บัญชี)
          </h5>
          <div className="text-xs text-slate-500 mt-1">
            แอดมินโรงเรียนสามารถสร้าง แก้ไข และกำหนดสิทธิ์ครู/ฝ่ายวิชาการ/แอดมินภายในโรงเรียนของตนเองได้ทั้งหมด
          </div>
        </div>
        <button onClick={openNew} className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold">
          <i className="fa-solid fa-user-plus mr-1.5" />
          สร้างบัญชีผู้ใช้ใหม่
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
              <th className="px-4 py-3">ชื่อผู้ใช้งาน (Username)</th>
              <th className="px-3 py-3">ชื่อ - สกุล</th>
              <th className="px-3 py-3">บทบาท (Role)</th>
              <th className="px-3 py-3">ตำแหน่ง</th>
              <th className="px-3 py-3 text-center">สถานะ</th>
              <th className="px-4 py-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => {
              const badge = ROLE_LABELS[u.role] || ROLE_LABELS.teacher;
              return (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-800">{u.username}</td>
                  <td className="px-3 py-3 font-semibold text-slate-900">
                    {u.full_name}
                    {u.id === currentUserId && (
                      <span className="ml-2 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-500">คุณ</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-slate-500">{u.position || '-'}</td>
                  <td className="px-3 py-3 text-center">
                    {u.is_active ? (
                      <span className="text-emerald-600 font-semibold text-xs">
                        <i className="fa-solid fa-circle-check mr-1" /> ใช้งานได้
                      </span>
                    ) : (
                      <span className="text-rose-600 font-semibold text-xs">
                        <i className="fa-solid fa-ban mr-1" /> ระงับ
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      <button onClick={() => openEdit(u)} className="rounded-lg border border-slate-200 hover:bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                        <i className="fa-solid fa-pen-to-square mr-1" /> แก้ไข
                      </button>
                      {u.id !== currentUserId && (
                        <button onClick={() => handleDelete(u)} className="rounded-lg border border-rose-200 hover:bg-rose-50 px-2.5 py-1 text-xs text-rose-600">
                          <i className="fa-solid fa-trash-can mr-1" /> ลบ
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-lg">
            <div className="bg-slate-50 py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <h5 className="font-bold text-base text-slate-900">
                <i className="fa-solid fa-user-plus text-blue-600 mr-2" />
                {editing ? 'แก้ไขบัญชีผู้ใช้ในโรงเรียน' : 'สร้างบัญชีผู้ใช้ใหม่ในโรงเรียน'}
              </h5>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="p-5 text-sm flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อผู้ใช้งาน (Username) *</label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editing)}
                      className={`${inputCls} disabled:bg-slate-50`}
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {editing ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน *'}
                    </label>
                    <input
                      type="password"
                      required={!editing}
                      className={inputCls}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อ - สกุล *</label>
                  <input
                    type="text"
                    required
                    className={inputCls}
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">บทบาท (Role)</label>
                    <select
                      className={inputCls}
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value as 'school_admin' | 'academic' | 'teacher' })}
                    >
                      <option value="teacher">ครูประจำชั้น / ครูผู้สอน</option>
                      <option value="academic">ฝ่ายวิชาการ</option>
                      <option value="school_admin">แอดมินโรงเรียน</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง</label>
                    <input
                      type="text"
                      className={inputCls}
                      value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">อีเมล</label>
                  <input
                    type="email"
                    className={inputCls}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>

                {editing && (
                  <div className="flex items-center gap-2">
                    <input
                      id="chk-active"
                      type="checkbox"
                      className="rounded border-slate-300 text-blue-600"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    />
                    <label htmlFor="chk-active" className="text-xs font-semibold cursor-pointer">
                      เปิดใช้งานบัญชีนี้
                    </label>
                  </div>
                )}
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
                  บันทึกบัญชีผู้ใช้
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
