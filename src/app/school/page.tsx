'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function SchoolRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth/me?scope=school')
      .then((r) => r.json())
      .then((me) => {
        if (me?.authenticated && me.school) {
          router.replace(`/${me.school.folder_name || me.school.slug}`);
        } else {
          router.replace('/');
        }
      })
      .catch(() => router.replace('/'));
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-white text-sm text-slate-500">
      <i className="fa-solid fa-spinner fa-spin mr-2 text-blue-600" />
      กำลังนำทางไปยังหน้าโรงเรียนของคุณ...
    </div>
  );
}
