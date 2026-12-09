'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [siteBrand, setSiteBrand] = useState({
    site_name: 'PP56 CORE',
    site_subtitle: 'ศูนย์ควบคุมผู้ดูแลระบบกลาง',
    logo_url: '',
  });

  useEffect(() => {
    fetch('/api/site-settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.site_name) {
          setSiteBrand({
            site_name: d.site_name,
            site_subtitle: d.site_subtitle || 'ศูนย์ควบคุมผู้ดูแลระบบกลาง',
            logo_url: d.logo_url || '',
          });
        }
      })
      .catch(() => {});

    fetch('/api/auth/me?scope=super_admin')
      .then((r) => r.json())
      .then((data) => {
        if (data?.authenticated && data.user?.role === 'super_admin') {
          router.replace('/super-admin');
        } else {
          setChecking(false);
        }
      })
      .catch(() => setChecking(false));
  }, [router]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portal: 'super_admin',
          username,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'เข้าสู่ระบบไม่สำเร็จ');
        setLoading(false);
        return;
      }
      router.push('/super-admin');
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center cs-login-bg">
        <div className="text-slate-500 text-sm">
          <i className="fa-solid fa-spinner fa-spin mr-2 text-indigo-600" />
          กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบกลาง...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen cs-login-bg flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between mb-4 px-1">
          <div className="flex items-center gap-2.5">
            {siteBrand.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={siteBrand.logo_url}
                alt={siteBrand.site_name}
                className="w-8 h-8 rounded-full border border-slate-200 bg-white object-cover"
              />
            ) : (
              <span className="w-8 h-8 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-indigo-600">
                <i className="fa-solid fa-shield-halved text-sm" />
              </span>
            )}
            <span className="font-bold text-sm text-slate-900 tracking-wide">
              {siteBrand.site_name}
            </span>
          </div>
          <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700">
            Super Admin Only
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-6 bg-slate-900 text-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
                <i className="fa-solid fa-user-shield text-base" />
              </div>
              <div>
                <div className="text-xs text-indigo-300 font-semibold">แยกสิทธิ์ขาดจากระบบโรงเรียน</div>
                <h1 className="text-lg font-bold">เข้าสู่ระบบผู้ดูแลระบบกลาง</h1>
              </div>
            </div>
          </div>

          <div className="p-6">
            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 py-2.5 px-3 text-xs mb-4 leading-relaxed" role="alert">
                <i className="fa-solid fa-circle-exclamation mr-2" />
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  บัญชีผู้ดูแลระบบกลาง (Username)
                </label>
                <div className="cs-search-box">
                  <i className="fa-solid fa-user-shield text-slate-400 text-xs" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="superadmin"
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
                className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold py-2.5 transition-colors shadow-xs"
              >
                <i className="fa-solid fa-arrow-right-to-bracket mr-2" />
                {loading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบผู้ดูแลระบบกลาง'}
              </button>
            </form>

            <hr className="my-5 border-slate-200" />

            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setUsername('superadmin');
                  setPassword('admin1234');
                  setError('');
                }}
                className="rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 font-semibold"
              >
                <i className="fa-solid fa-bolt mr-1.5" /> กรอกบัญชีทดสอบ (superadmin)
              </button>
              <button
                type="button"
                onClick={() => router.push('/')}
                className="text-slate-500 hover:text-slate-800 font-medium"
              >
                <i className="fa-solid fa-arrow-left mr-1" /> กลับหน้าหลัก
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
