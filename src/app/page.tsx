'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const DEMO_ACCOUNTS = [
  {
    label: 'บัญชีกลาง (Super Admin)',
    sub: 'จัดการโรงเรียน แอดมิน ฐานข้อมูล ลิงก์ และเว็บ',
    username: 'superadmin',
    password: 'admin1234',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: 'fa-solid fa-shield-halved',
  },
  {
    label: 'แอดมินโรงเรียนวัดสฎางค์',
    sub: 'จัดการผู้ใช้ภายใน + ระบบ ปพ.5-6',
    username: 'admin_watsadang',
    password: 'password123',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: 'fa-solid fa-school',
  },
  {
    label: 'ครูประจำชั้น ป.6 (วัดสฎางค์)',
    sub: 'เช็คชื่อ บันทึกคะแนน และออก ปพ.5-6',
    username: 'teacher_watsadang',
    password: 'password123',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: 'fa-solid fa-chalkboard-user',
  },
  {
    label: 'แอดมินโรงเรียนสาธิตพัฒนาฯ',
    sub: 'ทดสอบแยกข้อมูลและโฟลเดอร์ต่างโรงเรียน',
    username: 'admin_satit',
    password: 'password123',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: 'fa-solid fa-building-columns',
  },
];

export default function HomeLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [siteBrand, setSiteBrand] = useState({
    site_name: 'PP56 CORE',
    site_subtitle: 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
    logo_url: '',
  });

  useEffect(() => {
    fetch('/api/site-settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.site_name) {
          setSiteBrand({
            site_name: d.site_name,
            site_subtitle: d.site_subtitle || 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
            logo_url: d.logo_url || '',
          });
        }
      })
      .catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portal: 'unified', username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'เข้าสู่ระบบไม่สำเร็จ');
        setLoading(false);
        return;
      }
      router.push(
        data.redirectTo ||
          (data.user.role === 'super_admin'
            ? '/super-admin'
            : data.school?.folder_name
            ? `/${data.school.folder_name}`
            : '/school')
      );
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen cs-login-bg flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl">
        {/* Brand Top */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 px-1">
          <div className="flex items-center gap-2.5">
            {siteBrand.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={siteBrand.logo_url}
                alt={siteBrand.site_name}
                className="w-8 h-8 rounded-full border border-slate-200 bg-white object-cover"
              />
            ) : (
              <span className="w-8 h-8 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-blue-600">
                <i className="fa-solid fa-circle-dot text-sm" />
              </span>
            )}
            <span className="font-bold text-sm text-slate-900 tracking-wide">
              {siteBrand.site_name}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
            <i className="fa-solid fa-shield-halved text-blue-600" />
            {siteBrand.site_subtitle}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Minimal Showcase */}
            <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between bg-slate-50/70 border-b lg:border-b-0 lg:border-r border-slate-200">
              <div>
                <div className="text-xs text-slate-500 mb-2">แพลตฟอร์มวิชาการสถานศึกษา</div>
                <h1 className="text-2xl font-bold text-slate-900 leading-snug mb-3">
                  จัดการ ปพ.5 และ ปพ.6
                  <br />
                  ครบทุกโรงเรียนในที่เดียว
                </h1>
                <p className="text-xs text-slate-500 leading-relaxed mb-5">
                  เข้าสู่ระบบด้วยบัญชีของคุณ ระบบจะพาไปยังหน้าจัดการระบบกลางหรือหน้าจัดการ ปพ.5–6 ของโรงเรียนให้อัตโนมัติ พร้อมแยกฐานข้อมูลและโฟลเดอร์ขาดจากกัน
                </p>

                <div className="flex flex-col gap-2.5">
                  <div className="cs-mini-card cursor-default">
                    <div className="cs-mini-icon">
                      <i className="fa-solid fa-shield-halved" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-semibold text-xs text-slate-900">บัญชีกลาง (Super Admin)</div>
                      <div className="text-xs text-slate-500">
                        เพิ่ม/ลบโรงเรียน แอดมิน ฐานข้อมูล ลิงก์ และเว็บ
                      </div>
                    </div>
                  </div>
                  <div className="cs-mini-card cursor-default">
                    <div className="cs-mini-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                      <i className="fa-solid fa-folder-tree" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-semibold text-xs text-slate-900">แยกโฟลเดอร์และ DB อัตโนมัติ</div>
                      <div className="text-xs text-slate-500">
                        สร้าง/ลบโฟลเดอร์ตามโรงเรียน ไม่ปนกัน
                      </div>
                    </div>
                  </div>
                  <div className="cs-mini-card cursor-default">
                    <div className="cs-mini-icon" style={{ background: '#f5f3ff', color: '#6366f1' }}>
                      <i className="fa-solid fa-link" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-semibold text-xs text-slate-900">รองรับลิงก์เฉพาะโรงเรียน</div>
                      <div className="text-xs text-slate-500">
                        เข้าตรงผ่าน <Link href="/sadang_schools" className="text-blue-600 font-mono hover:underline">/sadang_schools</Link> ได้ทันที
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500">
                <i className="fa-solid fa-circle-check text-emerald-600 mr-1.5" />
                รองรับ ป.1 – ป.6 • ส่งออก .xlsx และพิมพ์ A4
              </div>
            </div>

            {/* Right Login Panel */}
            <div className="lg:col-span-7 bg-white p-6 md:p-8 flex flex-col justify-center">
              <div className="mb-5">
                <h2 className="text-xl font-bold text-slate-900 mb-1.5">เข้าสู่ระบบ</h2>
                <p className="text-slate-500 text-xs leading-relaxed">
                  กรอกชื่อผู้ใช้งานและรหัสผ่าน ระบบจะนำทางไปยังหน้าทำงานตามสิทธิ์ของบัญชีโดยอัตโนมัติ
                </p>
              </div>

              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 py-2.5 px-3 text-xs mb-4" role="alert">
                  <i className="fa-solid fa-circle-exclamation mr-2" />
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">ชื่อผู้ใช้งาน (Username)</label>
                  <div className="cs-search-box">
                    <i className="fa-solid fa-user text-slate-400 text-xs" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="เช่น superadmin หรือ admin_watsadang"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">รหัสผ่าน (Password)</label>
                  <div className="cs-search-box">
                    <i className="fa-solid fa-key text-slate-400 text-xs" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-xs`} />
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold py-2.5 transition-colors shadow-sm"
                >
                  <i className="fa-solid fa-arrow-right-to-bracket mr-2" />
                  {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
                </button>
              </form>

              <hr className="my-5 border-slate-200" />

              <div>
                <div className="text-xs font-semibold text-slate-500 mb-2.5">
                  <i className="fa-solid fa-bolt mr-1.5 text-amber-500" />
                  บัญชีทดสอบด่วน (คลิกเพื่อกรอกอัตโนมัติ)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => {
                        setUsername(acc.username);
                        setPassword(acc.password);
                        setError('');
                      }}
                      className="w-full text-left p-2.5 rounded-xl pp-demo-card h-full"
                    >
                      <div className="mb-1.5">
                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${acc.badgeClass}`}>
                          <i className={`${acc.icon} mr-1.5`} />
                          {acc.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">{acc.sub}</div>
                      <div className="font-mono text-xs text-slate-800 mt-1">
                        {acc.username} / {acc.password}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
