import { NextResponse } from 'next/server';
import { queryRows } from '@/lib/db/mysql';
import { getSiteSettings } from '@/lib/db/system';
import { ensureDemoSeedData } from '@/lib/seed';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    await ensureDemoSeedData();

    const schools = await queryRows(
      `SELECT id, school_code, name, slug, province, status FROM schools WHERE status = 'active' ORDER BY name ASC`
    );

    const site = await getSiteSettings();
    return NextResponse.json({
      schools,
      siteSettings: {
        site_name: site.site_name,
        site_subtitle: site.site_subtitle,
        logo_url: site.logo_url,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
