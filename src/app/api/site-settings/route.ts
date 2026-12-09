import { NextResponse } from 'next/server';
import { getSiteSettings } from '@/lib/db/system';

export async function GET() {
  try {
    const settings = await getSiteSettings();
    return NextResponse.json({
      site_name: settings.site_name,
      site_subtitle: settings.site_subtitle,
      logo_url: settings.logo_url,
      updated_at: settings.updated_at,
    });
  } catch (err) {
    console.error('[site-settings fallback]', err);
    return NextResponse.json({
      site_name: 'PP56 CORE',
      site_subtitle: 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
      logo_url: '',
      updated_at: new Date().toISOString(),
    });
  }
}
