import { NextResponse } from 'next/server';
import { getSiteSettings } from '@/lib/db/system';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    const settings = getSiteSettings();
    return NextResponse.json({
      site_name: settings.site_name,
      site_subtitle: settings.site_subtitle,
      logo_url: settings.logo_url,
      updated_at: settings.updated_at,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
