import { NextRequest, NextResponse } from 'next/server';
import { getSchoolBySlug, getSiteSettings } from '@/lib/db/system';
import { ensureDemoSeedData } from '@/lib/seed';
import { handleApiError } from '@/lib/api-utils';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    await ensureDemoSeedData();
    const { slug } = await context.params;
    const school = await getSchoolBySlug(slug);
    if (!school) {
      return NextResponse.json({ error: 'ไม่พบลิงก์เข้าใช้งานสำหรับโรงเรียนนี้' }, { status: 404 });
    }

    const site = await getSiteSettings();
    return NextResponse.json({
      school: {
        id: school.id,
        school_code: school.school_code,
        name: school.name,
        slug: school.slug,
        folder_name: school.folder_name,
        affiliation: school.affiliation,
        subdistrict: school.subdistrict,
        district: school.district,
        province: school.province,
        status: school.status,
      },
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
