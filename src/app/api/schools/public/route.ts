import { NextResponse } from 'next/server';
import { ensureSchoolSlugSchema, getSiteSettings, getSystemDb } from '@/lib/db/system';
import { ensureDemoSeedData } from '@/lib/seed';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    ensureDemoSeedData();
    const db = getSystemDb();
    ensureSchoolSlugSchema(db);

    const schools = db
      .prepare(
        `SELECT id, school_code, name, slug, province, status FROM schools WHERE status = 'active' ORDER BY name ASC`
      )
      .all();

    const site = getSiteSettings();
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
