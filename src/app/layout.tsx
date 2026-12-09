import type { Metadata } from 'next';
import { Sarabun } from 'next/font/google';
import '@fortawesome/fontawesome-free/css/all.min.css';
import './globals.css';
import { getSiteSettings } from '@/lib/db/system';

export const dynamic = 'force-dynamic';

const sarabun = Sarabun({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-sarabun',
});

export async function generateMetadata(): Promise<Metadata> {
  try {
    const settings = await getSiteSettings();
    return {
      title: `${settings.site_name} — ${settings.site_subtitle || 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์'}`,
      description:
        'ระบบบันทึกผลการพัฒนาคุณภาพผู้เรียน ปพ.5 และแบบรายงานผลการพัฒนาคุณภาพผู้เรียน ปพ.6 รองรับหลายโรงเรียนพร้อมแยกโฟลเดอร์จัดเก็บข้อมูลอิสระ',
    };
  } catch (err) {
    console.error('[generateMetadata fallback]', err);
    return {
      title: 'PP56 CORE — ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
      description:
        'ระบบบันทึกผลการพัฒนาคุณภาพผู้เรียน ปพ.5 และแบบรายงานผลการพัฒนาคุณภาพผู้เรียน ปพ.6 รองรับหลายโรงเรียนพร้อมแยกโฟลเดอร์จัดเก็บข้อมูลอิสระ',
    };
  }
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={sarabun.variable}>
      <body className={`${sarabun.className} min-h-screen`}>{children}</body>
    </html>
  );
}
