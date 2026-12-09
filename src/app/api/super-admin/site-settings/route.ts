import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext, requireRole } from '@/lib/auth';
import { getSiteSettings, updateSiteSettings, writeAuditLog } from '@/lib/db/system';
import { resolveSafeBrandingFile } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

const ALLOWED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
const MAX_LOGO_BYTES = 10 * 1024 * 1024; // 10 MB

function removeOldLogo(filename: string) {
  if (!filename) return;
  try {
    const oldPath = resolveSafeBrandingFile(filename);
    if (fs.existsSync(oldPath)) {
      fs.rmSync(oldPath, { force: true });
    }
  } catch {
    // ignore cleanup errors
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const body = await req.json();

    const current = getSiteSettings();
    let nextLogoFilename = current.logo_filename;
    if (body?.resetLogo === true) {
      removeOldLogo(current.logo_filename);
      nextLogoFilename = '';
    }

    const updated = updateSiteSettings({
      site_name: body?.site_name !== undefined ? String(body.site_name) : undefined,
      site_subtitle: body?.site_subtitle !== undefined ? String(body.site_subtitle) : undefined,
      logo_filename: body?.resetLogo === true ? nextLogoFilename : undefined,
    });

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      action: 'UPDATE_SITE_SETTINGS',
      details: `อัปเดตการตั้งค่าเว็บไซต์ (${updated.site_name})`,
    });

    return NextResponse.json({ siteSettings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = requireRole(await getAuthContext('super_admin'), ['super_admin']);
    const formData = await req.formData();
    const file = formData.get('logo');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'กรุณาเลือกไฟล์รูปโลโก้' }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
      return NextResponse.json({ error: 'ขนาดไฟล์โลโก้ต้องไม่เกิน 10 MB' }, { status: 400 });
    }

    const ext = path.extname(file.name || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return NextResponse.json(
        { error: 'รองรับเฉพาะไฟล์ PNG, JPG, WebP หรือ SVG เท่านั้น' },
        { status: 400 }
      );
    }

    const filename = `site-logo-${crypto.randomUUID().slice(0, 8)}${ext}`;
    const targetPath = resolveSafeBrandingFile(filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(targetPath, buffer);

    const prev = getSiteSettings();
    removeOldLogo(prev.logo_filename);

    const updated = updateSiteSettings({ logo_filename: filename });

    writeAuditLog({
      actorId: ctx.user.id,
      actorUsername: ctx.user.username,
      actorRole: ctx.user.role,
      action: 'UPLOAD_SITE_LOGO',
      details: `อัปโหลดโลโก้เว็บไซต์ใหม่ (${filename})`,
    });

    return NextResponse.json({ siteSettings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
