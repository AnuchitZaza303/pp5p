import fs from 'node:fs';
import { NextResponse } from 'next/server';
import { getSiteLogoBinary, getSiteSettings } from '@/lib/db/system';
import { resolveSafeBrandingFile } from '@/lib/storage';
import { handleApiError } from '@/lib/api-utils';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

export async function GET() {
  try {
    const binary = await getSiteLogoBinary();
    if (binary?.logo_data && binary.logo_data.length > 0) {
      return new NextResponse(new Uint8Array(binary.logo_data), {
        status: 200,
        headers: {
          'Content-Type': binary.logo_mime || 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const settings = await getSiteSettings();
    if (!settings.logo_filename) {
      return NextResponse.json({ error: 'No custom logo configured' }, { status: 404 });
    }
    const filePath = resolveSafeBrandingFile(settings.logo_filename);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Logo file not found' }, { status: 404 });
    }

    const ext = settings.logo_filename.slice(settings.logo_filename.lastIndexOf('.')).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const buffer = fs.readFileSync(filePath);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
