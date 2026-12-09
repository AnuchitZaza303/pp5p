'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

interface FolderStats {
  folderPath: string;
  exists: boolean;
  totalFiles: number;
  totalBytes: number;
  dbSizeBytes: number;
  byCategory: {
    uploads: { files: number; bytes: number };
    exports: { files: number; bytes: number };
    documents: { files: number; bytes: number };
  };
}

interface SchoolItem {
  id: string;
  school_code: string;
  name: string;
  folder_name: string;
  slug: string;
  affiliation: string;
  subdistrict: string;
  district: string;
  province: string;
  status: 'active' | 'suspended';
  created_at: string;
  userCount: number;
  adminCount: number;
  folderStats: FolderStats;
}

interface SchoolAdminItem {
  id: string;
  school_id: string;
  username: string;
  full_name: string;
  email: string;
  role: string;
  position: string;
  is_active: number;
  created_at: string;
}

interface DbInspection {
  dbPath: string;
  dbSizeBytes: number;
  integrity: string;
  journalMode: string;
  tables: Array<{ name: string; label: string; rows: number }>;
  totalRows: number;
}

interface SiteSettingsState {
  site_name: string;
  site_subtitle: string;
  logo_url: string;
}

type SectionKey = 'schools' | 'admins' | 'databases' | 'site';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15';

export default function SuperAdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [actorName, setActorName] = useState('');
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [search, setSearch] = useState('');
  const [activeSection, setActiveSection] = useState<SectionKey>('schools');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Add School modal
  const [showAddSchoolModal, setShowAddSchoolModal] = useState(false);
  const [submittingSchool, setSubmittingSchool] = useState(false);
  const [schoolForm, setSchoolForm] = useState({
    school_code: '',
    name: '',
    folder_name: '',
    slug: '',
    affiliation: '',
    subdistrict: '',
    district: '',
    province: '',
    admin_username: '',
    admin_password: '',
    admin_full_name: '',
    admin_position: 'แอดมินโรงเรียน',
    admin_email: '',
  });
  const [editingLinkSchool, setEditingLinkSchool] = useState<SchoolItem | null>(null);
  const [editSlugInput, setEditSlugInput] = useState('');
  const [savingSlug, setSavingSlug] = useState(false);

  // Rename Folder modal
  const [renamingFolderSchool, setRenamingFolderSchool] = useState<SchoolItem | null>(null);
  const [newFolderNameInput, setNewFolderNameInput] = useState('');
  const [syncSlugWithFolder, setSyncSlugWithFolder] = useState(false);
  const [renamingFolder, setRenamingFolder] = useState(false);

  // School Admins management state
  const [admins, setAdmins] = useState<SchoolAdminItem[]>([]);
  const [staffCount, setStaffCount] = useState(0);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [showAddAdminModal, setShowAddAdminModal] = useState(false);
  const [submittingAdmin, setSubmittingAdmin] = useState(false);
  const [adminForm, setAdminForm] = useState({
    username: '',
    password: '',
    full_name: '',
    position: 'ผู้ดูแลระบบโรงเรียน',
    email: '',
  });
  const [editingAdmin, setEditingAdmin] = useState<SchoolAdminItem | null>(null);
  const [editAdminForm, setEditAdminForm] = useState({
    full_name: '',
    position: '',
    email: '',
    password: '',
  });

  // School Database management state
  const [dbInspection, setDbInspection] = useState<DbInspection | null>(null);
  const [dbFolderStats, setDbFolderStats] = useState<FolderStats | null>(null);
  const [loadingDb, setLoadingDb] = useState(false);
  const [runningDbAction, setRunningDbAction] = useState('');

  // Site Settings state
  const [siteSettings, setSiteSettings] = useState<SiteSettingsState>({
    site_name: 'PP56 CORE',
    site_subtitle: 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
    logo_url: '',
  });
  const [siteForm, setSiteForm] = useState({
    site_name: 'PP56 CORE',
    site_subtitle: 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
  });
  const [savingSite, setSavingSite] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  function notify(type: 'ok' | 'err', msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 5000);
  }

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/super-admin/schools');
      if (res.status === 401 || res.status === 403) {
        router.replace('/super-admin/login');
        return;
      }
      const data = await res.json();
      setActorName(data.actor?.full_name || 'ผู้ดูแลระบบกลาง');
      const list: SchoolItem[] = data.schools || [];
      setSchools(list);
      if (list.length > 0) {
        setSelectedSchoolId((prev) => (prev && list.some((s) => s.id === prev) ? prev : list[0].id));
      } else {
        setSelectedSchoolId('');
      }
      if (data.siteSettings) {
        setSiteSettings(data.siteSettings);
        setSiteForm({
          site_name: data.siteSettings.site_name || 'PP56 CORE',
          site_subtitle: data.siteSettings.site_subtitle || '',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadSchoolAdmins = useCallback(async (schoolId: string) => {
    if (!schoolId) return;
    setLoadingAdmins(true);
    try {
      const res = await fetch(`/api/super-admin/schools/${encodeURIComponent(schoolId)}/admins`);
      const data = await res.json();
      if (res.ok) {
        setAdmins(data.admins || []);
        setStaffCount(data.staffCount || 0);
      }
    } finally {
      setLoadingAdmins(false);
    }
  }, []);

  const loadSchoolDb = useCallback(async (schoolId: string) => {
    if (!schoolId) return;
    setLoadingDb(true);
    try {
      const res = await fetch(`/api/super-admin/schools/${encodeURIComponent(schoolId)}/database`);
      const data = await res.json();
      if (res.ok) {
        setDbInspection(data.inspection || null);
        setDbFolderStats(data.folderStats || null);
      }
    } finally {
      setLoadingDb(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedSchoolId) return;
    if (activeSection === 'admins') {
      loadSchoolAdmins(selectedSchoolId);
    } else if (activeSection === 'databases') {
      loadSchoolDb(selectedSchoolId);
    }
  }, [activeSection, selectedSchoolId, loadSchoolAdmins, loadSchoolDb]);

  async function handleRegisterSchool(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingSchool(true);
    try {
      const res = await fetch('/api/super-admin/schools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schoolForm),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'เพิ่มโรงเรียนไม่สำเร็จ');
        return;
      }
      notify(
        'ok',
        `เพิ่มโรงเรียน "${data.school.name}" พร้อมโฟลเดอร์ ${data.school.folder_name} และบัญชีแอดมินเรียบร้อย`
      );
      setShowAddSchoolModal(false);
      setSchoolForm({
        school_code: '',
        name: '',
        folder_name: '',
        slug: '',
        affiliation: '',
        subdistrict: '',
        district: '',
        province: '',
        admin_username: '',
        admin_password: '',
        admin_full_name: '',
        admin_position: 'แอดมินโรงเรียน',
        admin_email: '',
      });
      setSelectedSchoolId(data.school.id);
      await loadData();
    } finally {
      setSubmittingSchool(false);
    }
  }

  async function handleToggleStatus(s: SchoolItem) {
    const nextStatus = s.status === 'active' ? 'suspended' : 'active';
    const res = await fetch(`/api/super-admin/schools/${s.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      notify('ok', `${nextStatus === 'active' ? 'เปิดใช้งาน' : 'ระงับสิทธิ์'}โรงเรียน ${s.name} เรียบร้อย`);
      await loadData();
    }
  }

  async function handleSaveSchoolSlug(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLinkSchool) return;
    setSavingSlug(true);
    try {
      const res = await fetch(`/api/super-admin/schools/${editingLinkSchool.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: editSlugInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'บันทึกลิงก์เข้าใช้งานไม่สำเร็จ');
        return;
      }
      notify('ok', `ตั้งค่าลิงก์เข้าโรงเรียน "${editingLinkSchool.name}" เป็น /${data.school.slug} เรียบร้อย`);
      setEditingLinkSchool(null);
      await loadData();
    } finally {
      setSavingSlug(false);
    }
  }

  function copySchoolLink(slug: string) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const fullUrl = `${origin}/${slug}`;
    navigator.clipboard?.writeText(fullUrl);
    notify('ok', `คัดลอกลิงก์ ${fullUrl} แล้ว`);
  }

  async function handleRenameFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!renamingFolderSchool) return;
    setRenamingFolder(true);
    try {
      const res = await fetch(`/api/super-admin/schools/${renamingFolderSchool.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder_name: newFolderNameInput,
          syncSlug: syncSlugWithFolder,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'เปลี่ยนชื่อโฟลเดอร์ไม่สำเร็จ');
        return;
      }
      notify(
        'ok',
        `เปลี่ยนชื่อโฟลเดอร์โรงเรียน "${renamingFolderSchool.name}" เป็น ${data.school.folder_name} เรียบร้อยแล้ว`
      );
      const renamedId = renamingFolderSchool.id;
      setRenamingFolderSchool(null);
      await loadData();
      if (activeSection === 'databases' && selectedSchoolId === renamedId) {
        await loadSchoolDb(renamedId);
      }
    } finally {
      setRenamingFolder(false);
    }
  }

  async function handleDeleteSchool(s: SchoolItem) {
    const ok = window.confirm(
      `ยืนยันการลบโรงเรียน "${s.name}" (${s.school_code})?\n\nระบบจะลบบัญชีผู้ใช้ ข้อมูล ปพ.5–6 ในฐานข้อมูล MySQL และโฟลเดอร์:\n${s.folderStats.folderPath}\nออกจากระบบถาวรโดยอัตโนมัติ`
    );
    if (!ok) return;
    const res = await fetch(`/api/super-admin/schools/${s.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'ลบโรงเรียนไม่สำเร็จ');
      return;
    }
    notify('ok', `ลบโรงเรียน "${s.name}" และโฟลเดอร์ ${s.folder_name} อัตโนมัติเรียบร้อย`);
    await loadData();
  }

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSchoolId) return;
    setSubmittingAdmin(true);
    try {
      const res = await fetch(`/api/super-admin/schools/${encodeURIComponent(selectedSchoolId)}/admins`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adminForm),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'เพิ่มบัญชีแอดมินโรงเรียนไม่สำเร็จ');
        return;
      }
      notify('ok', `เพิ่มบัญชีแอดมิน "${data.admin.username}" เรียบร้อย`);
      setShowAddAdminModal(false);
      setAdminForm({
        username: '',
        password: '',
        full_name: '',
        position: 'ผู้ดูแลระบบโรงเรียน',
        email: '',
      });
      await Promise.all([loadSchoolAdmins(selectedSchoolId), loadData()]);
    } finally {
      setSubmittingAdmin(false);
    }
  }

  async function handleToggleAdminActive(a: SchoolAdminItem) {
    if (!selectedSchoolId) return;
    const res = await fetch(
      `/api/super-admin/schools/${encodeURIComponent(selectedSchoolId)}/admins/${encodeURIComponent(a.id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !a.is_active }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'อัปเดตสถานะไม่สำเร็จ');
      return;
    }
    notify('ok', `${a.is_active ? 'ระงับ' : 'เปิดใช้งาน'}บัญชี ${a.username} เรียบร้อย`);
    await loadSchoolAdmins(selectedSchoolId);
  }

  async function handleSaveEditAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSchoolId || !editingAdmin) return;
    const payload: Record<string, string> = {
      full_name: editAdminForm.full_name,
      position: editAdminForm.position,
      email: editAdminForm.email,
    };
    if (editAdminForm.password.trim()) {
      payload.password = editAdminForm.password;
    }
    const res = await fetch(
      `/api/super-admin/schools/${encodeURIComponent(selectedSchoolId)}/admins/${encodeURIComponent(editingAdmin.id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'บันทึกข้อมูลแอดมินไม่สำเร็จ');
      return;
    }
    notify('ok', `อัปเดตบัญชีแอดมิน ${editingAdmin.username} เรียบร้อย`);
    setEditingAdmin(null);
    await loadSchoolAdmins(selectedSchoolId);
  }

  async function handleDeleteAdmin(a: SchoolAdminItem) {
    if (!selectedSchoolId) return;
    if (!window.confirm(`ยืนยันการลบบัญชีแอดมิน "${a.username}" (${a.full_name})?`)) return;
    const res = await fetch(
      `/api/super-admin/schools/${encodeURIComponent(selectedSchoolId)}/admins/${encodeURIComponent(a.id)}`,
      { method: 'DELETE' }
    );
    const data = await res.json();
    if (!res.ok) {
      notify('err', data.error || 'ลบบัญชีแอดมินไม่สำเร็จ');
      return;
    }
    notify('ok', `ลบบัญชีแอดมิน ${a.username} เรียบร้อย`);
    await Promise.all([loadSchoolAdmins(selectedSchoolId), loadData()]);
  }

  async function handleDbAction(action: 'vacuum' | 'repair_folders' | 'reset_db') {
    if (!selectedSchoolId) return;
    const targetSchool = schools.find((s) => s.id === selectedSchoolId);
    if (action === 'reset_db') {
      const confirmed = window.confirm(
        `คำเตือน: ยืนยันการรีเซ็ตข้อมูลของ "${targetSchool?.name || ''}"?\n\nข้อมูลนักเรียน คะแนน และเวลาเรียนทั้งหมดในฐานข้อมูล MySQL จะถูกล้างกลับเป็นค่าเริ่มต้น (บัญชีแอดมินโรงเรียนยังคงอยู่)`
      );
      if (!confirmed) return;
    }
    setRunningDbAction(action);
    try {
      const res = await fetch(
        `/api/super-admin/schools/${encodeURIComponent(selectedSchoolId)}/database`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'ดำเนินการฐานข้อมูลไม่สำเร็จ');
        return;
      }
      setDbInspection(data.inspection);
      setDbFolderStats(data.folderStats);
      notify('ok', data.message || 'ดำเนินการเรียบร้อย');
      await loadData();
    } finally {
      setRunningDbAction('');
    }
  }

  async function handleSaveSiteSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSite(true);
    try {
      const res = await fetch('/api/super-admin/site-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(siteForm),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'บันทึกการตั้งค่าเว็บไซต์ไม่สำเร็จ');
        return;
      }
      setSiteSettings(data.siteSettings);
      notify('ok', 'บันทึกชื่อและคำอธิบายเว็บไซต์เรียบร้อยแล้ว');
    } finally {
      setSavingSite(false);
    }
  }

  async function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('err', 'ขนาดไฟล์โลโก้ต้องไม่เกิน 10 MB');
      e.target.value = '';
      return;
    }
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await fetch('/api/super-admin/site-settings', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'อัปโหลดโลโก้ไม่สำเร็จ');
        return;
      }
      setSiteSettings(data.siteSettings);
      notify('ok', 'อัปโหลดโลโก้เว็บไซต์ใหม่เรียบร้อยแล้ว');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  }

  async function handleResetLogo() {
    const res = await fetch('/api/super-admin/site-settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resetLogo: true }),
    });
    const data = await res.json();
    if (res.ok) {
      setSiteSettings(data.siteSettings);
      notify('ok', 'รีเซ็ตกลับเป็นโลโก้เริ่มต้นแล้ว');
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'super_admin' }),
    });
    router.replace('/');
  }

  const filteredSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.school_code.toLowerCase().includes(q) ||
        s.folder_name.toLowerCase().includes(q) ||
        s.province.toLowerCase().includes(q)
    );
  }, [schools, search]);

  const totalBytes = schools.reduce((a, b) => a + b.folderStats.totalBytes, 0);
  const totalAdmins = schools.reduce((a, b) => a + b.adminCount, 0);
  const selectedSchool = schools.find((s) => s.id === selectedSchoolId) || null;

  return (
    <div className="flex flex-col lg:flex-row min-h-screen">
      {/* Minimal Left Sidebar */}
      <aside className="cs-sidebar justify-between">
        <div>
          {/* Site Logo & Name */}
          <div className="flex items-center justify-between px-1 mb-3">
            <div className="flex items-center gap-2 overflow-hidden">
              {siteSettings.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={siteSettings.logo_url}
                  alt={siteSettings.site_name}
                  className="w-7 h-7 rounded-full border border-slate-200 bg-white object-cover shrink-0"
                />
              ) : (
                <span className="w-7 h-7 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-blue-600 shrink-0">
                  <i className="fa-solid fa-circle-dot text-xs" />
                </span>
              )}
              <span className="font-bold text-sm text-slate-900 truncate tracking-wide">
                {siteSettings.site_name}
              </span>
            </div>
            <span className="cs-avatar" title={actorName}>SA</span>
          </div>

          {/* Search */}
          <div className="cs-search-box mb-3">
            <i className="fa-solid fa-magnifying-glass text-slate-400 text-xs" />
            <input
              type="text"
              placeholder="ค้นหาโรงเรียน..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="cs-kbd">⌘ K</span>
          </div>

          {/* 2 Quick Square Action Tiles */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <button
              type="button"
              onClick={() => setShowAddSchoolModal(true)}
              className="cs-quick-tile w-full"
            >
              <span className="cs-quick-tile-icon" style={{ background: '#f5f3ff', color: '#6366f1' }}>
                <i className="fa-solid fa-plus" />
              </span>
              <span>เพิ่มโรงเรียน</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('site')}
              className="cs-quick-tile w-full"
            >
              <span className="cs-quick-tile-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <i className="fa-solid fa-palette" />
              </span>
              <span>แก้ไขชื่อ/โลโก้</span>
            </button>
          </div>

          {/* Scoped Navigation */}
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => setActiveSection('schools')}
              className={`cs-nav-btn ${activeSection === 'schools' ? 'active' : ''}`}
            >
              <i className="fa-solid fa-school fa-fw" />
              <span>จัดการโรงเรียน ({schools.length})</span>
            </button>
            <button
              onClick={() => setActiveSection('admins')}
              className={`cs-nav-btn ${activeSection === 'admins' ? 'active' : ''}`}
            >
              <i className="fa-solid fa-user-shield fa-fw" />
              <span>บัญชีแอดมินโรงเรียน ({totalAdmins})</span>
            </button>
            <button
              onClick={() => setActiveSection('databases')}
              className={`cs-nav-btn ${activeSection === 'databases' ? 'active' : ''}`}
            >
              <i className="fa-solid fa-database fa-fw" />
              <span>ฐานข้อมูลแต่ละโรงเรียน</span>
            </button>
            <button
              onClick={() => setActiveSection('site')}
              className={`cs-nav-btn ${activeSection === 'site' ? 'active' : ''}`}
            >
              <i className="fa-solid fa-sliders fa-fw" />
              <span>ตั้งค่าเว็บ (ชื่อ &amp; โลโก้)</span>
            </button>
          </div>
        </div>

        {/* Bottom Storage Widget + Logout */}
        <div className="mt-4 flex flex-col gap-2">
          <div className="cs-usage-card">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900 mb-2">
              <span>พื้นที่แยกโฟลเดอร์รวม</span>
              <span className="tabular-nums text-slate-500">{formatBytes(totalBytes)}</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden mb-2">
              <div
                className="h-full bg-blue-600 rounded-full"
                style={{ width: `${Math.min(100, Math.max(8, schools.length * 18))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{schools.length} โรงเรียน</span>
              <span>แยก DB รายโรงเรียน</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between px-1">
            <span className="text-xs text-slate-500">ผู้ดูแลระบบกลาง</span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-rose-600 hover:text-rose-700 font-semibold"
            >
              <i className="fa-solid fa-right-from-bracket mr-1" /> ออกจากระบบ
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="cs-main-canvas flex-1 p-4 md:p-6">
        <div className="w-full max-w-[1320px] mx-auto">
          {toast && (
            <div
              className={`rounded-xl border px-4 py-3 mb-4 flex items-center justify-between ${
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

          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <div className="text-xs text-slate-500 mb-1">ศูนย์ควบคุมผู้ดูแลระบบกลาง • {siteSettings.site_name}</div>
              <h1 className="text-xl font-bold text-slate-900">
                {activeSection === 'schools' && 'เพิ่ม / ลบ และจัดการโรงเรียน'}
                {activeSection === 'admins' && 'จัดการบัญชีแอดมินโรงเรียน'}
                {activeSection === 'databases' && 'จัดการฐานข้อมูลของแต่ละโรงเรียน'}
                {activeSection === 'site' && 'แก้ไขข้อมูลเว็บไซต์ (ชื่อและโลโก้)'}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {activeSection === 'schools' && (
                <button
                  type="button"
                  onClick={() => setShowAddSchoolModal(true)}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold shadow-sm"
                >
                  <i className="fa-solid fa-plus mr-1.5" />
                  เพิ่มโรงเรียนใหม่
                </button>
              )}
              {activeSection === 'admins' && selectedSchool && (
                <button
                  type="button"
                  onClick={() => setShowAddAdminModal(true)}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold shadow-sm"
                >
                  <i className="fa-solid fa-user-plus mr-1.5" />
                  เพิ่มแอดมินโรงเรียน
                </button>
              )}
            </div>
          </div>

          {/* Quick Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 mb-1">โรงเรียนทั้งหมด</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">{schools.length} แห่ง</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 mb-1">แอดมินโรงเรียน</div>
              <div className="text-xl font-bold text-blue-600 tabular-nums">{totalAdmins} บัญชี</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 mb-1">ฐานข้อมูลแยกโรงเรียน</div>
              <div className="text-xl font-bold text-emerald-600 tabular-nums">{schools.length} DB</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 mb-1">พื้นที่จัดเก็บแยกอิสระ</div>
              <div className="text-xl font-bold text-sky-600 tabular-nums">{formatBytes(totalBytes)}</div>
            </div>
          </div>

          {/* SECTION 1: ADD / DELETE / MANAGE SCHOOLS */}
          {activeSection === 'schools' && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="py-3.5 px-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">รายชื่อโรงเรียนและโฟลเดอร์แยกอิสระ</h2>
                  <div className="text-xs text-slate-500 mt-1">
                    เพิ่มหรือลบโรงเรียน ระบบจะสร้างและลบโฟลเดอร์ + ข้อมูลเฉพาะของโรงเรียนใน MySQL ให้อัตโนมัติโดยไม่ปะปนกัน
                  </div>
                </div>
                <div className="cs-search-box min-w-[240px]">
                  <i className="fa-solid fa-magnifying-glass text-slate-400 text-xs" />
                  <input
                    type="text"
                    placeholder="กรองชื่อ / รหัส / จังหวัด..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                      <th className="px-4 py-2.5">รหัส / ชื่อโรงเรียน</th>
                      <th className="px-3 py-2.5">ลิงก์เข้าใช้งาน (URL)</th>
                      <th className="px-3 py-2.5">โฟลเดอร์แยกอิสระ &amp; MySQL</th>
                      <th className="px-3 py-2.5 text-center">แอดมิน</th>
                      <th className="px-3 py-2.5 text-center">สถานะ</th>
                      <th className="px-4 py-2.5 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-500 text-xs">
                          <i className="fa-solid fa-spinner fa-spin mr-2" /> กำลังโหลด...
                        </td>
                      </tr>
                    ) : filteredSchools.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-500 text-xs">
                          ไม่พบข้อมูลโรงเรียน
                        </td>
                      </tr>
                    ) : (
                      filteredSchools.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 space-y-0.5">
                            <div className="font-bold text-slate-900">{s.name}</div>
                            <div className="text-xs text-slate-500 font-mono">
                              รหัส: {s.school_code} • {s.province || '-'}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <a
                                href={`/${s.slug || s.folder_name}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 py-0.5 font-mono font-semibold"
                              >
                                <i className="fa-solid fa-link text-[10px]" />
                                /{s.slug || s.folder_name}
                              </a>
                              <button
                                type="button"
                                onClick={() => copySchoolLink(s.slug || s.folder_name)}
                                className="rounded border border-slate-200 hover:bg-slate-100 text-slate-500 px-1.5 py-0.5 text-[11px]"
                                title="คัดลอกลิงก์เข้าโรงเรียน"
                              >
                                <i className="fa-regular fa-copy" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLinkSchool(s);
                                  setEditSlugInput(s.slug || s.folder_name);
                                }}
                                className="rounded border border-slate-200 hover:bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px] font-medium"
                                title="แก้ไขลิงก์เข้าใช้งาน"
                              >
                                แก้ไขลิงก์
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-700">
                                <i className={`fa-solid fa-folder mr-1.5 ${s.folderStats.exists ? 'text-emerald-600' : 'text-rose-600'}`} />
                                {s.folder_name}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingFolderSchool(s);
                                  setNewFolderNameInput(s.folder_name);
                                  setSyncSlugWithFolder(false);
                                }}
                                className="rounded border border-slate-200 hover:bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px] font-medium"
                                title="เปลี่ยนชื่อโฟลเดอร์โรงเรียน"
                              >
                                <i className="fa-solid fa-pen-to-square mr-1" /> เปลี่ยนชื่อ
                              </button>
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              DB: {formatBytes(s.folderStats.dbSizeBytes)} • รวม {formatBytes(s.folderStats.totalBytes)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span className="inline-flex items-center rounded-full bg-sky-50 text-sky-700 px-2.5 py-0.5 text-xs font-semibold">
                              {s.adminCount} บัญชี
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {s.status === 'active' ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-xs font-semibold">
                                ใช้งานปกติ
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-amber-50 text-amber-700 px-2.5 py-0.5 text-xs font-semibold">
                                ระงับ
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex gap-1.5">
                              <button
                                onClick={() => {
                                  setSelectedSchoolId(s.id);
                                  setActiveSection('admins');
                                }}
                                className="rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2.5 py-1 text-xs font-semibold"
                                title="จัดการบัญชีแอดมินโรงเรียน"
                              >
                                <i className="fa-solid fa-user-shield mr-1" /> แอดมิน
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedSchoolId(s.id);
                                  setActiveSection('databases');
                                }}
                                className="rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 px-2.5 py-1 text-xs font-semibold"
                                title="จัดการฐานข้อมูล MySQL ของโรงเรียน"
                              >
                                <i className="fa-solid fa-database mr-1" /> ฐานข้อมูล
                              </button>
                              <button
                                onClick={() => handleToggleStatus(s)}
                                className="rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 px-2.5 py-1 text-xs"
                                title={s.status === 'active' ? 'ระงับโรงเรียน' : 'เปิดใช้งาน'}
                              >
                                <i className={`fa-solid ${s.status === 'active' ? 'fa-pause' : 'fa-play'}`} />
                              </button>
                              <button
                                onClick={() => handleDeleteSchool(s)}
                                className="rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 px-2.5 py-1 text-xs font-semibold"
                                title="ลบโรงเรียน + โฟลเดอร์ + ฐานข้อมูล"
                              >
                                <i className="fa-solid fa-trash-can mr-1" /> ลบโรงเรียน
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 2: MANAGE SCHOOL ADMIN ACCOUNTS */}
          {activeSection === 'admins' && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="py-3.5 px-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">บัญชีแอดมินประจำโรงเรียน</h2>
                  <div className="text-xs text-slate-500 mt-1">
                    เลือกโรงเรียนเพื่อเพิ่ม แก้ไข รีเซ็ตรหัสผ่าน หรือระงับสิทธิ์แอดมินของโรงเรียนนั้น
                    {staffCount > 0 && ` (และมีผู้ใช้ครู/วิชาการที่โรงเรียนสร้างเองอีก ${staffCount} บัญชี)`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 min-w-[240px]"
                    value={selectedSchoolId}
                    onChange={(e) => setSelectedSchoolId(e.target.value)}
                  >
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.school_code})
                      </option>
                    ))}
                  </select>
                  {selectedSchool && (
                    <button
                      onClick={() => setShowAddAdminModal(true)}
                      className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                    >
                      <i className="fa-solid fa-plus mr-1" /> เพิ่มแอดมิน
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                      <th className="px-4 py-2.5">Username</th>
                      <th className="px-3 py-2.5">ชื่อ-สกุล</th>
                      <th className="px-3 py-2.5">ตำแหน่ง / อีเมล</th>
                      <th className="px-3 py-2.5 text-center">สถานะ</th>
                      <th className="px-4 py-2.5 text-right">จัดการบัญชี</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingAdmins ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-slate-500 text-xs">
                          <i className="fa-solid fa-spinner fa-spin mr-2" /> กำลังโหลดบัญชีแอดมิน...
                        </td>
                      </tr>
                    ) : admins.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-slate-500 text-xs">
                          ไม่พบบัญชีแอดมินสำหรับโรงเรียนนี้
                        </td>
                      </tr>
                    ) : (
                      admins.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono font-bold text-blue-600">{a.username}</td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">{a.full_name}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500">
                            <div>{a.position || '-'}</div>
                            <div>{a.email || '-'}</div>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {a.is_active ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-xs font-semibold">
                                ใช้งานปกติ
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-rose-50 text-rose-700 px-2.5 py-0.5 text-xs font-semibold">
                                ถูกระงับ
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex gap-1.5">
                              <button
                                onClick={() => {
                                  setEditingAdmin(a);
                                  setEditAdminForm({
                                    full_name: a.full_name,
                                    position: a.position,
                                    email: a.email,
                                    password: '',
                                  });
                                }}
                                className="rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 px-2.5 py-1 text-xs font-medium"
                              >
                                <i className="fa-solid fa-key mr-1" /> แก้ไข / รีเซ็ตรหัส
                              </button>
                              <button
                                onClick={() => handleToggleAdminActive(a)}
                                className="rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 px-2.5 py-1 text-xs"
                              >
                                {a.is_active ? 'ระงับ' : 'เปิดใช้'}
                              </button>
                              <button
                                onClick={() => handleDeleteAdmin(a)}
                                className="rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 px-2.5 py-1 text-xs"
                                title="ลบบัญชีแอดมิน"
                              >
                                <i className="fa-solid fa-trash-can" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 3: MANAGE EACH SCHOOL'S DATABASE */}
          {activeSection === 'databases' && (
            <div className="flex flex-col gap-3">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">ตรวจสอบและจัดการฐานข้อมูลรายโรงเรียน</h2>
                  <div className="text-xs text-slate-500 mt-1">
                    แต่ละโรงเรียนมีข้อมูลแยกอิสระใน MySQL (ผูกตาม <span className="font-mono">school_id</span>) และโฟลเดอร์เก็บไฟล์แยกออกจากกัน
                  </div>
                </div>
                <select
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 min-w-[280px]"
                  value={selectedSchoolId}
                  onChange={(e) => setSelectedSchoolId(e.target.value)}
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.folder_name})
                    </option>
                  ))}
                </select>
              </div>

              {loadingDb ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                  <i className="fa-solid fa-spinner fa-spin mr-2 text-blue-600" /> กำลังตรวจสอบฐานข้อมูลโรงเรียน...
                </div>
              ) : dbInspection && selectedSchool ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 flex flex-col gap-3">
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-bold text-sm text-slate-900">
                          <i className="fa-solid fa-server text-blue-600 mr-2" />
                          ข้อมูลฐานข้อมูล: {selectedSchool.name}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            dbInspection.integrity === 'ok'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          Integrity: {dbInspection.integrity}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2 text-xs mb-4">
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-slate-500">โฟลเดอร์โรงเรียน</span>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingFolderSchool(selectedSchool);
                                setNewFolderNameInput(selectedSchool.folder_name);
                                setSyncSlugWithFolder(false);
                              }}
                              className="rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px] font-medium"
                            >
                              <i className="fa-solid fa-pen-to-square mr-1 text-blue-600" />
                              เปลี่ยนชื่อโฟลเดอร์
                            </button>
                          </div>
                          <div className="font-mono font-semibold text-slate-800 break-all">
                            {dbFolderStats?.folderPath || selectedSchool.folder_name}
                          </div>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 py-1.5">
                          <span className="text-slate-500">ขนาดข้อมูลใน MySQL (ประมาณ)</span>
                          <span className="font-bold tabular-nums">{formatBytes(dbInspection.dbSizeBytes)}</span>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 py-1.5">
                          <span className="text-slate-500">ขนาดโฟลเดอร์รวมทั้งหมด</span>
                          <span className="font-bold tabular-nums">
                            {formatBytes(dbFolderStats?.totalBytes ?? 0)} ({dbFolderStats?.totalFiles ?? 0} ไฟล์)
                          </span>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 py-1.5">
                          <span className="text-slate-500">Storage Engine</span>
                          <span className="font-mono font-semibold">{dbInspection.journalMode}</span>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <span className="text-slate-500">จำนวนเรคคอร์ดรวมทุกตาราง</span>
                          <span className="font-bold tabular-nums">{dbInspection.totalRows.toLocaleString('th-TH')} แถว</span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2">
                        <a
                          href={`/api/super-admin/schools/${encodeURIComponent(selectedSchool.id)}/database?download=1`}
                          className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white py-2 text-xs text-center font-semibold"
                        >
                          <i className="fa-solid fa-download mr-2" />
                          สำรอง / ดาวน์โหลดไฟล์ Backup (.sql)
                        </a>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={runningDbAction !== ''}
                            onClick={() => handleDbAction('vacuum')}
                            className="rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 py-1.5 text-xs font-medium"
                          >
                            <i className="fa-solid fa-compress mr-1" />
                            {runningDbAction === 'vacuum' ? 'กำลังวิเคราะห์...' : 'วิเคราะห์ / ปรับแต่งตาราง (ANALYZE)'}
                          </button>
                          <button
                            type="button"
                            disabled={runningDbAction !== ''}
                            onClick={() => handleDbAction('repair_folders')}
                            className="rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 py-1.5 text-xs font-medium"
                          >
                            <i className="fa-solid fa-folder-tree mr-1" />
                            {runningDbAction === 'repair_folders' ? 'กำลังตรวจ...' : 'ตรวจ/ซ่อมโฟลเดอร์'}
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={runningDbAction !== ''}
                          onClick={() => handleDbAction('reset_db')}
                          className="rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 py-1.5 text-xs font-semibold mt-1"
                        >
                          <i className="fa-solid fa-rotate-left mr-1" />
                          {runningDbAction === 'reset_db' ? 'กำลังรีเซ็ต...' : 'รีเซ็ตฐานข้อมูลโรงเรียน (Reset DB)'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
                      <div className="py-3 px-4 border-b border-slate-100">
                        <span className="font-bold text-sm text-slate-900">ตารางข้อมูลใน MySQL ของโรงเรียนนี้</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                              <th className="px-4 py-2">คำอธิบายตาราง</th>
                              <th className="px-3 py-2">ชื่อตาราง MySQL</th>
                              <th className="px-4 py-2 text-right">จำนวนแถว</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dbInspection.tables.map((t) => (
                              <tr key={t.name} className="hover:bg-slate-50/70">
                                <td className="px-4 py-2 font-semibold text-slate-900">{t.label}</td>
                                <td className="px-3 py-2 font-mono text-xs text-slate-500">{t.name}</td>
                                <td className="px-4 py-2 text-right tabular-nums font-bold text-slate-800">
                                  {t.rows.toLocaleString('th-TH')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                  กรุณาเลือกโรงเรียนเพื่อตรวจสอบฐานข้อมูล
                </div>
              )}
            </div>
          )}

          {/* SECTION 4: SITE SETTINGS (NAME & LOGO) */}
          {activeSection === 'site' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                  <h2 className="text-base font-bold text-slate-900 mb-1">แก้ไขข้อมูลเว็บไซต์หลัก</h2>
                  <p className="text-xs text-slate-500 mb-4">
                    ชื่อเว็บไซต์และคำอธิบายนี้จะแสดงบนหน้าเข้าสู่ระบบ แถบเมนูด้านข้าง และหัวแท็บเบราว์เซอร์ทั้งหมด
                  </p>

                  <form onSubmit={handleSaveSiteSettings} className="flex flex-col gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อเว็บไซต์ / ชื่อระบบ *</label>
                      <input
                        type="text"
                        required
                        className={inputCls}
                        value={siteForm.site_name}
                        onChange={(e) => setSiteForm({ ...siteForm, site_name: e.target.value })}
                        placeholder="เช่น PP56 CORE"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">คำอธิบายย่อย (Subtitle)</label>
                      <input
                        type="text"
                        className={inputCls}
                        value={siteForm.site_subtitle}
                        onChange={(e) => setSiteForm({ ...siteForm, site_subtitle: e.target.value })}
                        placeholder="เช่น ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์"
                      />
                    </div>
                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={savingSite}
                        className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold"
                      >
                        <i className="fa-solid fa-floppy-disk mr-2" />
                        {savingSite ? 'กำลังบันทึก...' : 'บันทึกชื่อเว็บไซต์'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                  <h2 className="text-base font-bold text-slate-900 mb-1">โลโก้เว็บไซต์ (Logo)</h2>
                  <p className="text-xs text-slate-500 mb-4">
                    รองรับไฟล์ PNG, JPG, WebP หรือ SVG ขนาดไม่เกิน 10 MB
                  </p>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 mb-4">
                    {siteSettings.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={siteSettings.logo_url}
                        alt={siteSettings.site_name}
                        className="w-12 h-12 rounded-full border border-slate-200 bg-white object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-12 h-12 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-blue-600 shrink-0">
                        <i className="fa-solid fa-circle-dot text-lg" />
                      </span>
                    )}
                    <div className="overflow-hidden">
                      <div className="font-bold text-sm text-slate-900 truncate">{siteForm.site_name || siteSettings.site_name}</div>
                      <div className="text-xs text-slate-500 truncate">{siteForm.site_subtitle || siteSettings.site_subtitle}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <label className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer">
                      <i className="fa-solid fa-upload mr-2" />
                      {uploadingLogo ? 'กำลังอัปโหลด...' : 'อัปโหลดโลโก้ใหม่'}
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        disabled={uploadingLogo}
                        onChange={handleUploadLogo}
                      />
                    </label>
                    {siteSettings.logo_url && (
                      <button
                        type="button"
                        onClick={handleResetLogo}
                        className="rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 px-3 py-2 text-xs font-semibold"
                      >
                        <i className="fa-solid fa-trash-can mr-1" /> ใช้โลโก้เริ่มต้น
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Register School Modal */}
      {showAddSchoolModal && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-2xl">
            <div className="py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h5 className="font-bold text-base text-slate-900">เพิ่มโรงเรียนใหม่</h5>
                <div className="text-xs text-slate-500">สร้างโฟลเดอร์แยกอิสระ ข้อมูลเริ่มต้นใน MySQL และบัญชีแอดมินโรงเรียนอัตโนมัติ</div>
              </div>
              <button type="button" onClick={() => setShowAddSchoolModal(false)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>

            <form onSubmit={handleRegisterSchool} className="flex flex-col overflow-hidden">
              <div className="pp-modal-body p-5 text-sm space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสโรงเรียน *</label>
                    <input
                      type="text"
                      required
                      className={inputCls}
                      value={schoolForm.school_code}
                      onChange={(e) => setSchoolForm({ ...schoolForm, school_code: e.target.value })}
                      placeholder="เช่น 1014310088"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อโรงเรียน *</label>
                    <input
                      type="text"
                      required
                      className={inputCls}
                      value={schoolForm.name}
                      onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ชื่อโฟลเดอร์โรงเรียน (a-z, 0-9, _ หรือ -)
                    </label>
                    <input
                      type="text"
                      className={`${inputCls} font-mono`}
                      value={schoolForm.folder_name}
                      onChange={(e) => setSchoolForm({ ...schoolForm, folder_name: e.target.value })}
                      placeholder="เว้นว่างเพื่อสร้างอัตโนมัติ"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ลิงก์เข้าใช้งาน (URL Slug)
                    </label>
                    <input
                      type="text"
                      className={`${inputCls} font-mono`}
                      value={schoolForm.slug}
                      onChange={(e) => setSchoolForm({ ...schoolForm, slug: e.target.value })}
                      placeholder="เช่น sadang_schools"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">สังกัด</label>
                    <input
                      type="text"
                      className={inputCls}
                      value={schoolForm.affiliation}
                      onChange={(e) => setSchoolForm({ ...schoolForm, affiliation: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ตำบล</label>
                      <input
                        type="text"
                        className={inputCls}
                        value={schoolForm.subdistrict}
                        onChange={(e) => setSchoolForm({ ...schoolForm, subdistrict: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">อำเภอ</label>
                      <input
                        type="text"
                        className={inputCls}
                        value={schoolForm.district}
                        onChange={(e) => setSchoolForm({ ...schoolForm, district: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">จังหวัด</label>
                      <input
                        type="text"
                        className={inputCls}
                        value={schoolForm.province}
                        onChange={(e) => setSchoolForm({ ...schoolForm, province: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <hr className="border-slate-200" />

                <div>
                  <div className="text-xs font-bold text-blue-600 mb-2">บัญชีแอดมินโรงเรียนตั้งต้น</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Username *</label>
                      <input
                        type="text"
                        required
                        className={inputCls}
                        value={schoolForm.admin_username}
                        onChange={(e) => setSchoolForm({ ...schoolForm, admin_username: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่าน *</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        className={inputCls}
                        value={schoolForm.admin_password}
                        onChange={(e) => setSchoolForm({ ...schoolForm, admin_password: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อ-สกุล ผู้ดูแลโรงเรียน *</label>
                      <input
                        type="text"
                        required
                        className={inputCls}
                        value={schoolForm.admin_full_name}
                        onChange={(e) => setSchoolForm({ ...schoolForm, admin_full_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง</label>
                      <input
                        type="text"
                        className={inputCls}
                        value={schoolForm.admin_position}
                        onChange={(e) => setSchoolForm({ ...schoolForm, admin_position: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="py-3 px-5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSchoolModal(false)}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-1.5 text-xs font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submittingSchool}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold"
                >
                  {submittingSchool ? 'กำลังสร้าง...' : 'ยืนยันเพิ่มโรงเรียน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add School Admin Modal */}
      {showAddAdminModal && selectedSchool && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-lg">
            <div className="py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h5 className="font-bold text-base text-slate-900">เพิ่มบัญชีแอดมินโรงเรียน</h5>
                <div className="text-xs text-slate-500">{selectedSchool.name}</div>
              </div>
              <button type="button" onClick={() => setShowAddAdminModal(false)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>
            <form onSubmit={handleAddAdmin}>
              <div className="p-5 flex flex-col gap-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    className={inputCls}
                    value={adminForm.username}
                    onChange={(e) => setAdminForm({ ...adminForm, username: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่าน *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    className={inputCls}
                    value={adminForm.password}
                    onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อ-สกุล *</label>
                  <input
                    type="text"
                    required
                    className={inputCls}
                    value={adminForm.full_name}
                    onChange={(e) => setAdminForm({ ...adminForm, full_name: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง</label>
                    <input
                      type="text"
                      className={inputCls}
                      value={adminForm.position}
                      onChange={(e) => setAdminForm({ ...adminForm, position: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">อีเมล</label>
                    <input
                      type="email"
                      className={inputCls}
                      value={adminForm.email}
                      onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="py-3 px-5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddAdminModal(false)}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-1.5 text-xs font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submittingAdmin}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold"
                >
                  {submittingAdmin ? 'กำลังบันทึก...' : 'สร้างบัญชีแอดมิน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Reset Password School Admin Modal */}
      {editingAdmin && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-md">
            <div className="py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h5 className="font-bold text-base text-slate-900">แก้ไขบัญชีแอดมิน: {editingAdmin.username}</h5>
                <div className="text-xs text-slate-500">ระบุรหัสผ่านใหม่เฉพาะกรณีต้องการรีเซ็ตรหัสผ่าน</div>
              </div>
              <button type="button" onClick={() => setEditingAdmin(null)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>
            <form onSubmit={handleSaveEditAdmin}>
              <div className="p-5 flex flex-col gap-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อ-สกุล *</label>
                  <input
                    type="text"
                    required
                    className={inputCls}
                    value={editAdminForm.full_name}
                    onChange={(e) => setEditAdminForm({ ...editAdminForm, full_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ตำแหน่ง</label>
                  <input
                    type="text"
                    className={inputCls}
                    value={editAdminForm.position}
                    onChange={(e) => setEditAdminForm({ ...editAdminForm, position: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">อีเมล</label>
                  <input
                    type="email"
                    className={inputCls}
                    value={editAdminForm.email}
                    onChange={(e) => setEditAdminForm({ ...editAdminForm, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)</label>
                  <input
                    type="password"
                    minLength={6}
                    className={inputCls}
                    value={editAdminForm.password}
                    onChange={(e) => setEditAdminForm({ ...editAdminForm, password: e.target.value })}
                    placeholder="อย่างน้อย 6 ตัวอักษร"
                  />
                </div>
              </div>
              <div className="py-3 px-5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAdmin(null)}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-1.5 text-xs font-semibold"
                >
                  ยกเลิก
                </button>
                <button type="submit" className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold">
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit School Access Link Modal */}
      {editingLinkSchool && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-lg">
            <div className="py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h5 className="font-bold text-base text-slate-900">
                  <i className="fa-solid fa-link text-blue-600 mr-2" />
                  ตั้งค่าลิงก์เข้าใช้งานโรงเรียน
                </h5>
                <div className="text-xs text-slate-500 mt-0.5">{editingLinkSchool.name}</div>
              </div>
              <button type="button" onClick={() => setEditingLinkSchool(null)} className="text-slate-400 hover:text-slate-700">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>
            <form onSubmit={handleSaveSchoolSlug}>
              <div className="p-5 flex flex-col gap-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    URL Slug (a-z, 0-9, _ หรือ -) *
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden bg-white">
                    <span className="bg-slate-50 border-r border-slate-200 px-3 py-1.5 text-xs font-mono text-slate-500 whitespace-nowrap">
                      {typeof window !== 'undefined' ? window.location.origin : ''}/
                    </span>
                    <input
                      type="text"
                      required
                      className="w-full px-3 py-1.5 text-sm font-mono text-slate-900 focus:outline-none"
                      value={editSlugInput}
                      onChange={(e) => setEditSlugInput(e.target.value)}
                      placeholder="เช่น sadang_schools"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                  <div>
                    <div className="text-slate-500 mb-0.5">ชื่อโฟลเดอร์ของโรงเรียนนี้:</div>
                    <div className="font-mono font-semibold text-slate-800">{editingLinkSchool.folder_name}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditSlugInput(editingLinkSchool.folder_name.toLowerCase())}
                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 px-3 py-1.5 text-xs font-semibold"
                  >
                    <i className="fa-regular fa-folder mr-1.5 text-blue-600" />
                    ใช้ตามชื่อโฟลเดอร์
                  </button>
                </div>

                <div className="text-xs text-slate-500 leading-relaxed">
                  ผู้ดูแลโรงเรียนและครูของโรงเรียนนี้จะสามารถเข้าสู่ระบบได้โดยตรงผ่านลิงก์{' '}
                  <span className="font-mono font-semibold text-blue-600">
                    /{(editSlugInput || editingLinkSchool.folder_name).toLowerCase()}
                  </span>
                </div>
              </div>
              <div className="py-3 px-5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingLinkSchool(null)}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-1.5 text-xs font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingSlug}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold"
                >
                  {savingSlug ? 'กำลังบันทึก...' : 'บันทึกลิงก์เข้าโรงเรียน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename School Folder Modal */}
      {renamingFolderSchool && (
        <div className="pp-modal-backdrop" role="dialog">
          <div className="pp-modal-card max-w-lg">
            <div className="py-3.5 px-5 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h5 className="font-bold text-base text-slate-900">
                  <i className="fa-solid fa-folder-open text-blue-600 mr-2" />
                  เปลี่ยนชื่อโฟลเดอร์โรงเรียน
                </h5>
                <div className="text-xs text-slate-500 mt-0.5">{renamingFolderSchool.name}</div>
              </div>
              <button
                type="button"
                onClick={() => setRenamingFolderSchool(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>
            <form onSubmit={handleRenameFolder}>
              <div className="p-5 flex flex-col gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                  <div className="text-slate-500">โฟลเดอร์ปัจจุบัน:</div>
                  <div className="font-mono font-semibold text-slate-800 break-all">
                    {renamingFolderSchool.folderStats.folderPath}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อโฟลเดอร์ใหม่ (a-z, A-Z, 0-9, _ หรือ -) *
                  </label>
                  <input
                    type="text"
                    required
                    className={`${inputCls} font-mono`}
                    value={newFolderNameInput}
                    onChange={(e) => setNewFolderNameInput(e.target.value)}
                    placeholder="เช่น sadang_school_data"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-blue-600"
                    checked={syncSlugWithFolder}
                    onChange={(e) => setSyncSlugWithFolder(e.target.checked)}
                  />
                  <span>
                    ตั้งค่าลิงก์เข้าโรงเรียนเป็น{' '}
                    <span className="font-mono font-semibold text-blue-600">
                      /{(newFolderNameInput || renamingFolderSchool.folder_name).toLowerCase()}
                    </span>{' '}
                    ตามชื่อโฟลเดอร์ใหม่ด้วย
                  </span>
                </label>

                <div className="text-xs text-slate-500 leading-relaxed">
                  ระบบจะย้ายไฟล์ใน <span className="font-mono">uploads/</span>, <span className="font-mono">exports/</span> และ{' '}
                  <span className="font-mono">documents/</span> ไปยังโฟลเดอร์ใหม่และอัปเดตฐานข้อมูล MySQL โดยข้อมูลไม่สูญหาย
                </div>
              </div>
              <div className="py-3 px-5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenamingFolderSchool(null)}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-1.5 text-xs font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={renamingFolder}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold"
                >
                  {renamingFolder ? 'กำลังย้ายโฟลเดอร์...' : 'ยืนยันเปลี่ยนชื่อโฟลเดอร์'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
