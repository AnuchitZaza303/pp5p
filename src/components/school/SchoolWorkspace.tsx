'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import BasicInfoTab from '@/components/school/BasicInfoTab';
import StudentsTab from '@/components/school/StudentsTab';
import SubjectsTab from '@/components/school/SubjectsTab';
import AttendanceTab from '@/components/school/AttendanceTab';
import ScoresTab from '@/components/school/ScoresTab';
import AssessmentsTab from '@/components/school/AssessmentsTab';
import ReportsPP5Tab from '@/components/school/ReportsPP5Tab';
import ReportPP6Tab from '@/components/school/ReportPP6Tab';
import SchoolFilesTab from '@/components/school/SchoolFilesTab';
import SchoolUsersTab from '@/components/school/SchoolUsersTab';

type TabKey =
  | 'home'
  | 'basic'
  | 'students'
  | 'subjects'
  | 'attendance'
  | 'scores'
  | 'assessments'
  | 'pp5'
  | 'pp6'
  | 'files'
  | 'users';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const COPILOT_FAQ = [
  {
    q: 'เกณฑ์การตัดเกรด ปพ.5–6 คำนวณอย่างไร?',
    a: 'คะแนนรวม = คะแนนระหว่างเรียน (เทียบสัดส่วน เช่น 70) + ปลายภาค (30) ตัดเกรด 8 ระดับ: ≥79.5 ได้ 4, ≥74.5 ได้ 3.5, ≥69.5 ได้ 3, ..., <49.5 ได้ 0 และรายปีนำ (ภ.1+ภ.2)/2',
  },
  {
    q: 'เกณฑ์เวลาเรียนและคุณลักษณะประเมินอย่างไร?',
    a: 'เวลาเรียนต้องมาเรียนไม่น้อยกว่าร้อยละ 80 จึงจะผ่าน ส่วนการอ่านฯ และคุณลักษณะ 8 ด้าน ใช้ระดับ 0–3 (≥2.5 ดีเยี่ยม, ≥1.5 ดี, ≥1 ผ่าน)',
  },
];

function SchoolWorkspaceInner() {
  const router = useRouter();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [authUser, setAuthUser] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [school, setSchool] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [profile, setProfile] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [classrooms, setClassrooms] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [folderStats, setFolderStats] = useState<any>(null);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('');
  const [siteBrand, setSiteBrand] = useState({ site_name: 'PP56 CORE', logo_url: '' });
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [menuFilter, setMenuFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [newClassModal, setNewClassModal] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotAnswer, setCopilotAnswer] = useState(
    'สวัสดีครับ! เลือกเมนูทางซ้ายหรือคลิกการ์ดด่วนเพื่อเริ่มจัดการข้อมูล ปพ.5–6 ของโรงเรียนได้เลยครับ'
  );
  const [newClassForm, setNewClassForm] = useState({
    academic_year: '2568',
    grade_level: 'ประถมศึกษาปีที่ 6',
    room_name: '2',
  });
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  function notify(type: 'ok' | 'err', msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 5000);
  }

  const loadWorkspace = useCallback(async () => {
    try {
      const meRes = await fetch('/api/auth/me?scope=school');
      const me = await meRes.json();
      if (!me.authenticated || !me.user || !me.school) {
        router.replace('/');
        return;
      }
      setAuthUser(me.user);

      fetch('/api/site-settings')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.site_name) {
            setSiteBrand({ site_name: d.site_name, logo_url: d.logo_url || '' });
          }
        })
        .catch(() => {});

      const effectiveSchoolId = me.school.id;
      if (!effectiveSchoolId) {
        router.replace('/');
        return;
      }

      const [clRes, filesRes] = await Promise.all([
        fetch(`/api/pp56/classrooms?schoolId=${encodeURIComponent(effectiveSchoolId)}`),
        fetch(`/api/school/files?schoolId=${encodeURIComponent(effectiveSchoolId)}`),
      ]);
      if (!clRes.ok) {
        router.replace('/');
        return;
      }
      const clData = await clRes.json();
      const filesData = filesRes.ok ? await filesRes.json() : null;
      setSchool(me.school);
      setProfile(clData.profile);
      setFolderStats(filesData?.folderStats || null);
      const list = clData.classrooms || [];
      setClassrooms(list);
      if (list.length > 0 && (!selectedClassroomId || !list.some((c: { id: string }) => c.id === selectedClassroomId))) {
        setSelectedClassroomId(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [router, selectedClassroomId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  async function handleCreateClassroom(e: React.FormEvent) {
    e.preventDefault();
    if (!school) return;
    const res = await fetch('/api/pp56/classrooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schoolId: school.id, ...newClassForm }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'สร้างห้องเรียนไม่สำเร็จ');
      return;
    }
    notify('ok', `สร้างห้องเรียน ${newClassForm.grade_level}/${newClassForm.room_name} เรียบร้อย`);
    setNewClassModal(false);
    setSelectedClassroomId(data.classroom.id);
    await loadWorkspace();
  }

  async function handleQuickExport() {
    if (!school || !activeClassroom) return;
    setExporting(true);
    try {
      const res = await fetch('/api/pp56/excel/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: school.id, classroomId: activeClassroom.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'ส่งออก Excel ไม่สำเร็จ');
        return;
      }
      notify('ok', `บันทึกไฟล์ ${data.originalName} ในโฟลเดอร์โรงเรียนแล้ว`);
      window.open(data.downloadUrl, '_blank');
      await loadWorkspace();
    } finally {
      setExporting(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'school' }),
    });
    router.replace('/');
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-sm text-slate-500">
        <i className="fa-solid fa-spinner fa-spin mr-2 text-blue-600" />
        กำลังโหลดระบบ ปพ.5–6 ของโรงเรียน...
      </div>
    );
  }

  if (!school || !authUser) return null;

  const activeClassroom = classrooms.find((c) => c.id === selectedClassroomId) || classrooms[0];
  const canManageUsers = authUser.role === 'school_admin';

  const navItems: Array<{ key: TabKey; label: string; sub: string; icon: string; color: string; bg: string }> = [
    { key: 'home', label: 'หน้าหลัก', sub: 'ภาพรวมและเมนูด่วน', icon: 'fa-solid fa-house', color: '#4f46e5', bg: '#eef2ff' },
    { key: 'basic', label: 'ข้อมูลพื้นฐาน', sub: 'โรงเรียน / ผู้ลงนาม', icon: 'fa-solid fa-sliders', color: '#2563eb', bg: '#eff6ff' },
    { key: 'students', label: 'ข้อมูลนักเรียน (นร.1–4)', sub: 'ทะเบียน / ผู้ปกครอง', icon: 'fa-solid fa-users', color: '#0284c7', bg: '#e0f2fe' },
    { key: 'subjects', label: 'กำหนดรายวิชา', sub: 'หน่วยกิต / สัดส่วน 70:30', icon: 'fa-solid fa-book-open', color: '#7c3aed', bg: '#f5f3ff' },
    { key: 'attendance', label: 'เวลาเรียน (11 เดือน)', sub: 'เช็คชื่อ & สรุป 80%', icon: 'fa-solid fa-calendar-check', color: '#059669', bg: '#ecfdf5' },
    { key: 'scores', label: 'บันทึกคะแนนรายวิชา', sub: 'ระหว่างเรียน / ปลายภาค', icon: 'fa-solid fa-calculator', color: '#d97706', bg: '#fffbeb' },
    { key: 'assessments', label: 'อ่านฯ / คุณลักษณะฯ', sub: '8 ประการ & กิจกรรม', icon: 'fa-solid fa-award', color: '#db2777', bg: '#fdf2f8' },
    { key: 'pp5', label: 'รายงาน ปพ.5 & กราฟ', sub: 'สรุปเกรด & แผนภูมิ', icon: 'fa-solid fa-chart-column', color: '#2563eb', bg: '#eff6ff' },
    { key: 'pp6', label: 'ใบรายงานผล ปพ.6', sub: 'รายปี / ภ.1 พิมพ์ A4', icon: 'fa-solid fa-file-lines', color: '#0d9488', bg: '#f0fdfa' },
    { key: 'files', label: 'คลังไฟล์โรงเรียน', sub: 'นำเข้า-ส่งออก Excel', icon: 'fa-solid fa-folder-open', color: '#4f46e5', bg: '#eef2ff' },
    ...(canManageUsers
      ? [{ key: 'users' as TabKey, label: 'จัดการผู้ใช้ในโรงเรียน', sub: 'บัญชีครู / วิชาการ', icon: 'fa-solid fa-user-gear', color: '#334155', bg: '#f1f5f9' }]
      : []),
  ];

  const filteredNav = menuFilter.trim()
    ? navItems.filter((i) => i.label.toLowerCase().includes(menuFilter.toLowerCase()) || i.sub.toLowerCase().includes(menuFilter.toLowerCase()))
    : navItems;

  const todayThai = new Date().toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const initials = String(authUser.full_name || 'U').slice(0, 2);

  return (
    <div className="flex flex-col lg:flex-row min-h-screen">
      {/* Minimal Left Sidebar */}
      <aside className="no-print cs-sidebar justify-between">
        <div>
          {/* School Brand + Avatar */}
          <div className="flex items-center justify-between px-1 mb-3">
            <div className="flex items-center gap-2 overflow-hidden">
              {siteBrand.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={siteBrand.logo_url}
                  alt={siteBrand.site_name}
                  className="w-7 h-7 rounded-full border border-slate-200 bg-white object-cover shrink-0"
                />
              ) : (
                <span className="w-7 h-7 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-blue-600 shrink-0">
                  <i className="fa-solid fa-graduation-cap text-xs" />
                </span>
              )}
              <div className="overflow-hidden space-y-0.5">
                <div className="font-bold text-xs text-slate-900 truncate">{school.name}</div>
                <div className="text-[11px] text-slate-500 truncate">{siteBrand.site_name}</div>
              </div>
            </div>
            <span className="cs-avatar" title={authUser.full_name}>{initials}</span>
          </div>

          {/* Search box */}
          <div className="cs-search-box mb-3">
            <i className="fa-solid fa-magnifying-glass text-slate-400 text-xs" />
            <input
              type="text"
              placeholder="ค้นหาเมนู..."
              value={menuFilter}
              onChange={(e) => setMenuFilter(e.target.value)}
            />
            <span className="cs-kbd">⌘ K</span>
          </div>

          {/* 2 Square Quick-Action Tiles */}
          <div className="grid grid-cols-2 gap-2 mb-3">
            <button type="button" onClick={() => setNewClassModal(true)} className="cs-quick-tile w-full">
              <span className="cs-quick-tile-icon" style={{ background: '#f5f3ff', color: '#6366f1' }}>
                <i className="fa-solid fa-chalkboard-user" />
              </span>
              <span>เพิ่มห้องเรียน</span>
            </button>
            <button
              type="button"
              onClick={handleQuickExport}
              disabled={exporting}
              className="cs-quick-tile w-full"
            >
              <span className="cs-quick-tile-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                <i className={`fa-solid ${exporting ? 'fa-spinner fa-spin' : 'fa-file-excel'}`} />
              </span>
              <span>ส่งออก .xlsx</span>
            </button>
          </div>

          {/* Navigation Menu */}
          <div className="flex flex-col gap-1.5">
            {filteredNav.map((item) => (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`cs-nav-btn ${activeTab === item.key ? 'active' : ''}`}
              >
                <i className={`${item.icon} fa-fw`} />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Storage Card + Footer */}
        <div className="mt-4 flex flex-col gap-2">
          <div className="cs-usage-card">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900 mb-1">
              <span>โฟลเดอร์โรงเรียน</span>
              <span className="tabular-nums text-slate-500">{formatBytes(folderStats?.totalBytes || 0)}</span>
            </div>
            <div className="font-mono text-[11px] text-slate-500 truncate mb-2">
              {school.folder_name}
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden mb-2">
              <div className="h-full bg-blue-600 rounded-full" style={{ width: '35%' }} />
            </div>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('files')}
                className="rounded border border-slate-200 hover:bg-slate-50 px-2 py-0.5 text-xs text-slate-700"
              >
                เปิดคลังไฟล์
              </button>
              <span className="text-slate-500">{folderStats?.totalFiles || 0} ไฟล์</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setCopilotOpen((v) => !v)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              <i className="fa-regular fa-circle-question mr-1" /> คู่มือ ปพ.5–6
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-rose-600 hover:text-rose-700 font-semibold"
            >
              <i className="fa-solid fa-right-from-bracket mr-1" /> ออก
            </button>
          </div>
        </div>
      </aside>

      {/* Main Canvas */}
      <main className="cs-main-canvas flex-1 p-4 md:p-6">
        <div className="w-full max-w-[1320px] mx-auto">
          {/* Top Greeting & Classroom Selector */}
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="text-xs text-slate-500 mb-1">
                {todayThai} • รหัสโรงเรียน {school.school_code}
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                {activeTab === 'home'
                  ? `ยินดีต้อนรับ, ${authUser.full_name}!`
                  : navItems.find((i) => i.key === activeTab)?.label}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeClassroom?.id || ''}
                onChange={(e) => setSelectedClassroomId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
              >
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade_level} ห้อง {c.room_name} (ปี {c.academic_year})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setCopilotOpen((v) => !v)}
                className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <i className="fa-solid fa-wand-magic-sparkles mr-1.5 text-blue-600" />
                ผู้ช่วย ปพ.5–6
              </button>
            </div>
          </div>

          {toast && (
            <div
              className={`no-print rounded-xl border px-4 py-3 mb-4 flex items-center justify-between ${
                toast.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
              role="alert"
            >
              <div className="text-sm font-semibold">
                <i className={`fa-solid ${toast.type === 'ok' ? 'fa-circle-check' : 'fa-triangle-exclamation'} mr-2`} />
                {toast.msg}
              </div>
              <button type="button" onClick={() => setToast(null)} className="text-xs opacity-70 hover:opacity-100">
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
          )}

          {/* Home Overview (Causal Style) */}
          {activeTab === 'home' && (
            <>
              <div className="cs-command-bar mb-4">
                <i className="fa-solid fa-magnifying-glass text-slate-400 text-sm" />
                <input
                  type="text"
                  placeholder="ค้นหาเมนู เช่น นักเรียน, เวลาเรียน, คะแนน, ปพ.6, ส่งออก Excel..."
                  value={menuFilter}
                  onChange={(e) => setMenuFilter(e.target.value)}
                />
                <span className="cs-kbd">⌘ K</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                <div onClick={() => setActiveTab('scores')} className="cs-feature-card featured">
                  <div className="cs-preview-box">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-blue-50 text-blue-600 text-xs">
                        <i className="fa-solid fa-calculator" />
                      </span>
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-emerald-50 text-emerald-600 text-xs">
                        <i className="fa-solid fa-calendar-check" />
                      </span>
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-amber-50 text-amber-600 text-xs">
                        <i className="fa-solid fa-award" />
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 text-center">
                      บันทึกคะแนนระหว่างเรียน ปลายภาค และคำนวณเกรด 4–0 อัตโนมัติ
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm text-slate-900">เริ่มบันทึกคะแนนรายวิชา</div>
                      <div className="text-xs text-slate-500 mt-1">
                        {activeClassroom?.grade_level} ห้อง {activeClassroom?.room_name} • ปีการศึกษา{' '}
                        {activeClassroom?.academic_year}
                      </div>
                    </div>
                    <span className="cs-circle-go">
                      <i className="fa-solid fa-chevron-right" />
                    </span>
                  </div>
                </div>

                <div onClick={() => setActiveTab('pp6')} className="cs-feature-card">
                  <div className="cs-preview-box">
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <span className="rounded-lg bg-sky-50 text-sky-700 px-3 py-1.5 text-xs font-semibold">
                        <i className="fa-solid fa-file-lines mr-1.5" /> ปพ.6 รายปี / ภ.1
                      </span>
                      <span className="rounded-lg bg-emerald-50 text-emerald-700 px-3 py-1.5 text-xs font-semibold">
                        <i className="fa-solid fa-file-excel mr-1.5" /> ส่งออก .xlsx
                      </span>
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm text-slate-900">ออกรายงาน ปพ.5 และใบ ปพ.6</div>
                      <div className="text-xs text-slate-500 mt-1">
                        ดูสรุปผลการเรียนรายห้อง พิมพ์ A4 รายบุคคล หรือส่งออก Excel
                      </div>
                    </div>
                    <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700">
                      เปิดรายงาน
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <h2 className="text-base font-bold text-slate-900">เมนูด่วนงาน ปพ.5–6</h2>
                  <span className="rounded-full bg-indigo-50 text-indigo-700 px-2.5 py-0.5 text-xs font-semibold">
                    {activeClassroom?.grade_level} ห้อง {activeClassroom?.room_name}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mb-3.5">เข้าถึงงานทะเบียน วัดผล ประเมินผล และคลังไฟล์ของโรงเรียนอย่างรวดเร็ว</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {filteredNav
                    .filter((i) => i.key !== 'home')
                    .map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setActiveTab(item.key)}
                        className="cs-mini-card"
                      >
                        <div className="cs-mini-icon" style={{ background: item.bg, color: item.color }}>
                          <i className={item.icon} />
                        </div>
                        <div className="overflow-hidden space-y-0.5">
                          <div className="font-bold text-sm text-slate-900 truncate">{item.label}</div>
                          <div className="text-xs text-slate-500 truncate">{item.sub}</div>
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            </>
          )}

          {activeClassroom && activeTab === 'basic' && (
            <BasicInfoTab
              schoolId={school.id}
              profile={profile}
              classroom={activeClassroom}
              onSaved={loadWorkspace}
              notify={notify}
            />
          )}
          {activeClassroom && activeTab === 'students' && (
            <StudentsTab schoolId={school.id} classroomId={activeClassroom.id} notify={notify} />
          )}
          {activeClassroom && activeTab === 'subjects' && (
            <SubjectsTab schoolId={school.id} classroomId={activeClassroom.id} notify={notify} />
          )}
          {activeClassroom && activeTab === 'attendance' && (
            <AttendanceTab schoolId={school.id} classroomId={activeClassroom.id} notify={notify} />
          )}
          {activeClassroom && activeTab === 'scores' && (
            <ScoresTab schoolId={school.id} classroomId={activeClassroom.id} notify={notify} />
          )}
          {activeClassroom && activeTab === 'assessments' && (
            <AssessmentsTab schoolId={school.id} classroomId={activeClassroom.id} notify={notify} />
          )}
          {activeClassroom && activeTab === 'pp5' && (
            <ReportsPP5Tab schoolId={school.id} classroomId={activeClassroom.id} notify={notify} />
          )}
          {activeClassroom && activeTab === 'pp6' && (
            <ReportPP6Tab schoolId={school.id} classroomId={activeClassroom.id} />
          )}
          {activeClassroom && activeTab === 'files' && (
            <SchoolFilesTab
              schoolId={school.id}
              classroomId={activeClassroom.id}
              folderName={school.folder_name}
              notify={notify}
              onImported={loadWorkspace}
            />
          )}
          {activeTab === 'users' && canManageUsers && (
            <SchoolUsersTab schoolId={school.id} currentUserId={authUser.id} notify={notify} />
          )}
        </div>
      </main>

      {/* Floating Copilot-Style Assistant */}
      {copilotOpen && (
        <div className="no-print cs-copilot-window">
          <div className="cs-copilot-header">
            <span>
              <i className="fa-solid fa-table-cells mr-2" />
              ผู้ช่วย ปพ.5–6
            </span>
            <button type="button" onClick={() => setCopilotOpen(false)} className="text-white hover:opacity-80">
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
          <div className="p-3.5 flex flex-col gap-3 text-xs">
            <div className="bg-slate-50 rounded-xl p-3 text-slate-700 leading-relaxed">
              {copilotAnswer}
            </div>
            <div className="flex flex-col gap-2">
              {COPILOT_FAQ.map((item) => (
                <button
                  key={item.q}
                  type="button"
                  onClick={() => setCopilotAnswer(item.a)}
                  className="rounded-full border border-slate-200 hover:bg-slate-50 text-left px-3 py-1.5 text-xs text-slate-700"
                >
                  {item.q}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Classroom Dialog */}
      {newClassModal && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-md">
            <div className="py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <h6 className="font-bold text-base text-slate-900">เพิ่มห้องเรียนใหม่</h6>
              <button type="button" onClick={() => setNewClassModal(false)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>
            <form onSubmit={handleCreateClassroom}>
              <div className="p-5 flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ปีการศึกษา (พ.ศ.)</label>
                  <input
                    type="text"
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                    value={newClassForm.academic_year}
                    onChange={(e) => setNewClassForm({ ...newClassForm, academic_year: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ระดับชั้น</label>
                  <select
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                    value={newClassForm.grade_level}
                    onChange={(e) => setNewClassForm({ ...newClassForm, grade_level: e.target.value })}
                  >
                    {[
                      'ประถมศึกษาปีที่ 1',
                      'ประถมศึกษาปีที่ 2',
                      'ประถมศึกษาปีที่ 3',
                      'ประถมศึกษาปีที่ 4',
                      'ประถมศึกษาปีที่ 5',
                      'ประถมศึกษาปีที่ 6',
                    ].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ห้อง</label>
                  <input
                    type="text"
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                    value={newClassForm.room_name}
                    onChange={(e) => setNewClassForm({ ...newClassForm, room_name: e.target.value })}
                  />
                </div>
              </div>
              <div className="py-3 px-5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewClassModal(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  ยกเลิก
                </button>
                <button type="submit" className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold">
                  สร้างห้องเรียน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SchoolWorkspace() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          <i className="fa-solid fa-spinner fa-spin mr-2 text-blue-600" /> กำลังโหลด...
        </div>
      }
    >
      <SchoolWorkspaceInner />
    </Suspense>
  );
}
