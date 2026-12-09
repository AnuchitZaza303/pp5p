import { NextRequest, NextResponse } from 'next/server';
import { AuthScope, getAuthContext } from '@/lib/auth';
import { ensureDemoSeedData } from '@/lib/seed';
import { getSchoolFolderStats } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

export async function GET(req: NextRequest) {
  try {
    await ensureDemoSeedData();
    const rawScope = req.nextUrl.searchParams.get('scope');
    if (rawScope !== 'super_admin' && rawScope !== 'school') {
      return NextResponse.json({ authenticated: false, user: null, school: null });
    }
    const scope: AuthScope = rawScope;
    const ctx = await getAuthContext(scope);
    if (!ctx) {
      return NextResponse.json({ authenticated: false, user: null, school: null });
    }
    const folderStats = ctx.school ? getSchoolFolderStats(ctx.school.folder_name) : null;
    return NextResponse.json({
      authenticated: true,
      scope,
      user: ctx.user,
      school: ctx.school,
      folderStats,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
