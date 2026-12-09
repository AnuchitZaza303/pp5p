'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import SchoolWorkspace from '@/components/school/SchoolWorkspace';

interface SchoolPortalInfo {
  id: string;
  school_code: string;
  name: string;
  slug: string;
  folder_name: string;
  affiliation: string;
  subdistrict: string;
  district: string;
  province: string;
  status: 'active' | 'suspended';
}

interface SiteBrandInfo {
  site_name: string;
  site_subtitle: string;
  logo_url: string;
}

export default function SchoolSlugPortalPage() {
  const params = useParams<{ schoolSlug: string }>();
  const router = useRouter();
  const slug = String(params?.schoolSlug || '');

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [school, setSchool] = useState<SchoolPortalInfo | null>(null);
  const [siteBrand, setSiteBrand] = useState<SiteBrandInfo>({
    site_name: 'PP56 CORE',
    site_subtitle: 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
    logo_url: '',
  });
  const [authorizedForThisSchool, setAuthorizedForThisSchool] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [mismatchUser, setMismatchUser] = useState<{ user: any; school: any } | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
      try {
        const [schRes, meRes] = await Promise.all([
          fetch(`/api/schools/by-slug/${encodeURIComponent(slug)}`),
          fetch('/api/auth/me?scope=school'),
        ]);
        if (!active) return;

        if (!schRes.ok) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        const schData = await schRes.json();
        const meData = await meRes.json();

        setSchool(schData.school);
        if (schData.siteSettings) {
          setSiteBrand(schData.siteSettings);
        }

        if (meData?.authenticated && meData.user) {
          if (meData.user.school_id === schData.school.id) {
            setAuthorizedForThisSchool(true);
          } else {
            setMismatchUser({ user: meData.user, school: meData.school });
          }
        }
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!school) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portal: 'school',
          username,
          password,
          expectedSchoolId: school.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'เข้าสู่ระบบไม่สำเร็จ');
        setSubmitting(false);
        return;
      }
      setMismatchUser(null);
      setAuthorizedForThisSchool(true);
      setSubmitting(false);
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
      setSubmitting(false);
    }
  }

  async function handleSwitchLogout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'school' }),
    });
    setMismatchUser(null);
    setAuthorizedForThisSchool(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center cs-login-bg">
        <div className="text-slate-500 text-sm">
          <i className="fa-solid fa-spinner fa-spin mr-2 text-blue-600" />
          กำลังโหลดระบบโรงเรียน...
        </div>
      </div>
    );
  }

  if (notFound || !school) {
    return (
      <div className="min-h-screen cs-login-bg flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8 max-w-md w-full text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 inline-flex items-center justify-center mx-auto">
            <i className="fa-solid fa-link-slash text-lg" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">ไม่พบลิงก์เข้าใช้งานโรงเรียนนี้</h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            ลิงก์ <span className="font-mono text-slate-700">/{slug}</span> อาจถูกลบ เปลี่ยนชื่อ หรือยังไม่ถูกลงทะเบียนในระบบกลาง
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => router.push('/')}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold"
            >
              กลับหน้าเข้าสู่ระบบหลัก
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authorizedForThisSchool) {
    return <SchoolWorkspace />;
  }

  return (
    <div className="min-h-screen cs-login-bg flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-lg">
        {/* Top Website Brand */}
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
              <span className="w-8 h-8 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-blue-600">
                <i className="fa-solid fa-graduation-cap text-sm" />
              </span>
            )}
            <span className="font-bold text-sm text-slate-900 tracking-wide">
              {siteBrand.site_name}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-xs text-blue-700">
            /{school.folder_name}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {/* School Banner */}
          <div className="p-6 bg-slate-50/80 border-b border-slate-200">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <i className="fa-solid fa-school text-base" />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-blue-600">
                  พอร์ทัลระบบ ปพ.5 – ปพ.6 ประจำโรงเรียน
                </div>
                <h1 className="text-lg font-bold text-slate-900">{school.name}</h1>
                <div className="text-xs text-slate-500 leading-relaxed">
                  รหัสโรงเรียน {school.school_code}
                  {school.province ? ` • จังหวัด${school.province}` : ''}
                </div>
              </div>
            </div>
          </div>

          <div className="p-6">
            {school.status !== 'active' ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-800 p-4 text-xs leading-relaxed">
                <i className="fa-solid fa-triangle-exclamation mr-2" />
                ขณะนี้บัญชีของโรงเรียนนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบกลาง
              </div>
            ) : mismatchUser ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-sky-50 border border-sky-200 text-sky-900 p-4 text-xs leading-relaxed">
                  คุณกำลังเข้าสู่ระบบในนาม <strong>{mismatchUser.user.full_name}</strong> ({mismatchUser.user.username}) ซึ่งไม่ได้สังกัดโรงเรียนนี้
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSwitchLogout}
                    className="flex-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white py-2 text-xs font-semibold"
                  >
                    ออกจากระบบเพื่อเข้าใช้งาน {school.name}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        mismatchUser.school?.folder_name
                          ? `/${mismatchUser.school.folder_name}`
                          : '/'
                      )
                    }
                    className="rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-semibold"
                  >
                    กลับโรงเรียนของฉัน
                  </button>
                </div>
              </div>
            ) : (
              <>
                {error && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 py-2.5 px-3 text-xs mb-4" role="alert">
                    <i className="fa-solid fa-circle-exclamation mr-2" />
                    {error}
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      ชื่อผู้ใช้งานของโรงเรียน (Username)
                    </label>
                    <div className="cs-search-box">
                      <i className="fa-solid fa-user text-slate-400 text-xs" />
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="กรอก Username แอดมินโรงเรียน หรือ ครู"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      รหัสผ่าน (Password)
                    </label>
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
                    disabled={submitting}
                    className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold py-2.5 transition-colors shadow-xs"
                  >
                    <i className="fa-solid fa-arrow-right-to-bracket mr-2" />
                    {submitting ? 'กำลังเข้าสู่ระบบ...' : `เข้าสู่ระบบ ${school.name}`}
                  </button>
                </form>
              </>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>โฟลเดอร์ฐานข้อมูล: <span className="font-mono">{school.folder_name}</span></span>
              <button
                type="button"
                onClick={() => router.push('/')}
                className="text-blue-600 hover:underline font-medium"
              >
                หน้า Login หลัก
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
