import crypto from 'node:crypto';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import {
  buildSchoolFolderName,
  ensureSchoolFolders,
  getSchoolDir,
  removeSchoolFolder,
  renameSchoolDir,
  validateSafeFolderName,
} from '../storage';
import { execSql, queryOne, withMysqlTx } from './mysql';
import { initSchoolDb } from './school';

export type UserRole = 'super_admin' | 'school_admin' | 'academic' | 'teacher';

export interface SchoolRecord {
  id: string;
  school_code: string;
  name: string;
  folder_name: string;
  slug: string;
  affiliation: string;
  subdistrict: string;
  district: string;
  province: string;
  status: 'active' | 'suspended';
  created_at: string;
  updated_at: string;
}

export interface UserRecord {
  id: string;
  school_id: string | null;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  position: string;
  assigned_class_ids: string;
  password_hash: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_id: string | null;
  actor_username: string | null;
  actor_role: string | null;
  school_id: string | null;
  action: string;
  details: string;
  created_at: string;
}

export interface SiteSettingsRecord {
  id: number;
  site_name: string;
  site_subtitle: string;
  logo_filename: string;
  logo_mime: string;
  logo_data: Buffer | null;
  updated_at: string;
}

const RESERVED_SLUGS = new Set([
  'api',
  'super-admin',
  'school',
  'login',
  'logout',
  'admin',
  'register',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  '_next',
  'assets',
  'static',
]);

export async function normalizeAndValidateSchoolSlug(
  rawSlug: string | undefined,
  fallbackFolderName: string,
  excludeSchoolId?: string
): Promise<string> {
  const candidate = (rawSlug && rawSlug.trim() ? rawSlug.trim() : fallbackFolderName).toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(candidate)) {
    throw new Error(
      'ลิงก์โรงเรียนต้องใช้ตัวอักษรภาษาอังกฤษพิมพ์เล็ก (a-z), ตัวเลข (0-9), _ หรือ - ยาว 2–64 ตัวอักษร'
    );
  }
  if (RESERVED_SLUGS.has(candidate) || candidate.startsWith('_next')) {
    throw new Error(`ชื่อลิงก์ "${candidate}" เป็นคำสงวนของระบบ กรุณาใช้ชื่ออื่น`);
  }
  const dup = excludeSchoolId
    ? await queryOne<{ id: string }>(`SELECT id FROM schools WHERE slug = ? AND id != ?`, [
        candidate,
        excludeSchoolId,
      ])
    : await queryOne<{ id: string }>(`SELECT id FROM schools WHERE slug = ?`, [candidate]);
  if (dup) {
    throw new Error(`ลิงก์ "/${candidate}" ถูกใช้งานโดยโรงเรียนอื่นแล้ว`);
  }
  return candidate;
}

export async function getSchoolBySlug(slug: string): Promise<SchoolRecord | undefined> {
  const key = slug.trim();
  return queryOne<SchoolRecord>(
    `SELECT * FROM schools WHERE LOWER(slug) = LOWER(?) OR LOWER(folder_name) = LOWER(?) LIMIT 1`,
    [key, key]
  );
}

export async function getSiteSettings(): Promise<{
  id: number;
  site_name: string;
  site_subtitle: string;
  logo_filename: string;
  logo_mime: string;
  logo_url: string;
  updated_at: string;
}> {
  const row = await queryOne<SiteSettingsRecord>(
    `SELECT id, site_name, site_subtitle, logo_filename, logo_mime, updated_at FROM site_settings WHERE id = 1`
  );
  const s = row || {
    id: 1,
    site_name: 'PP56 CORE',
    site_subtitle: 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
    logo_filename: '',
    logo_mime: '',
    updated_at: new Date().toISOString(),
  };
  return {
    ...s,
    logo_url: s.logo_filename
      ? `/api/site-settings/logo?v=${encodeURIComponent(s.updated_at)}`
      : '',
  };
}

export async function getSiteLogoBinary(): Promise<{
  logo_filename: string;
  logo_mime: string;
  logo_data: Buffer | null;
} | undefined> {
  return queryOne<{ logo_filename: string; logo_mime: string; logo_data: Buffer | null }>(
    `SELECT logo_filename, logo_mime, logo_data FROM site_settings WHERE id = 1`
  );
}

export async function updateSiteSettings(input: {
  site_name?: string;
  site_subtitle?: string;
  logo_filename?: string;
  logo_mime?: string;
  logo_data?: Buffer | null;
}): Promise<{
  id: number;
  site_name: string;
  site_subtitle: string;
  logo_filename: string;
  logo_mime: string;
  logo_url: string;
  updated_at: string;
}> {
  const current = await getSiteSettings();
  const now = new Date().toISOString();
  const site_name =
    input.site_name !== undefined ? input.site_name.trim() || 'PP56 CORE' : current.site_name;
  const site_subtitle =
    input.site_subtitle !== undefined ? input.site_subtitle.trim() : current.site_subtitle;
  const logo_filename =
    input.logo_filename !== undefined ? input.logo_filename : current.logo_filename;
  const logo_mime = input.logo_mime !== undefined ? input.logo_mime : current.logo_mime;

  if (input.logo_data !== undefined) {
    await execSql(
      `UPDATE site_settings
       SET site_name = ?, site_subtitle = ?, logo_filename = ?, logo_mime = ?, logo_data = ?, updated_at = ?
       WHERE id = 1`,
      [site_name, site_subtitle, logo_filename, logo_mime, input.logo_data, now]
    );
  } else {
    await execSql(
      `UPDATE site_settings
       SET site_name = ?, site_subtitle = ?, logo_filename = ?, logo_mime = ?, updated_at = ?
       WHERE id = 1`,
      [site_name, site_subtitle, logo_filename, logo_mime, now]
    );
  }

  return getSiteSettings();
}

export async function writeAuditLog(params: {
  actorId?: string | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  schoolId?: string | null;
  action: string;
  details?: string;
}): Promise<void> {
  await execSql(
    `INSERT INTO audit_logs (id, actor_id, actor_username, actor_role, school_id, action, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      params.actorId ?? null,
      params.actorUsername ?? null,
      params.actorRole ?? null,
      params.schoolId ?? null,
      params.action,
      params.details ?? '',
      new Date().toISOString(),
    ]
  );
}

export interface RegisterSchoolInput {
  id?: string;
  admin_id?: string;
  school_code: string;
  name: string;
  folder_name?: string;
  slug?: string;
  affiliation?: string;
  subdistrict?: string;
  district?: string;
  province?: string;
  admin_username: string;
  admin_password: string;
  admin_full_name: string;
  admin_email?: string;
  admin_position?: string;
}

export async function registerSchoolWithAdmin(input: RegisterSchoolInput): Promise<{
  school: SchoolRecord;
  adminUser: Omit<UserRecord, 'password_hash'>;
}> {
  const schoolId = input.id?.trim() || crypto.randomUUID();
  const folderName =
    input.folder_name && input.folder_name.trim()
      ? validateSafeFolderName(input.folder_name)
      : buildSchoolFolderName(input.school_code, schoolId);

  const dupFolder = await queryOne<{ id: string }>(
    `SELECT id FROM schools WHERE LOWER(folder_name) = LOWER(?)`,
    [folderName]
  );
  if (dupFolder) {
    throw new Error(`ชื่อโฟลเดอร์ "${folderName}" ถูกใช้งานแล้ว`);
  }

  const slug = await normalizeAndValidateSchoolSlug(input.slug, folderName);
  const now = new Date().toISOString();

  const existingSchool = await queryOne<{ id: string }>(
    `SELECT id FROM schools WHERE school_code = ?`,
    [input.school_code.trim()]
  );
  if (existingSchool) {
    throw new Error('รหัสโรงเรียนนี้ถูกลงทะเบียนในระบบแล้ว');
  }
  const existingUser = await queryOne<{ id: string }>(
    `SELECT id FROM users WHERE username = ?`,
    [input.admin_username.trim()]
  );
  if (existingUser) {
    throw new Error('ชื่อผู้ใช้งาน (Username) ของแอดมินโรงเรียนนี้ถูกใช้งานแล้ว');
  }

  // Create isolated folder directory (best-effort on serverless)
  try {
    ensureSchoolFolders(folderName);
  } catch {
    // ignore read-only FS errors if any
  }

  try {
    const adminId = input.admin_id?.trim() || crypto.randomUUID();
    const passwordHash = bcrypt.hashSync(input.admin_password, 10);

    await withMysqlTx(async (conn) => {
      await conn.query(
        `INSERT INTO schools (id, school_code, name, folder_name, slug, affiliation, subdistrict, district, province, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [
          schoolId,
          input.school_code.trim(),
          input.name.trim(),
          folderName,
          slug,
          input.affiliation?.trim() || '',
          input.subdistrict?.trim() || '',
          input.district?.trim() || '',
          input.province?.trim() || '',
          now,
          now,
        ]
      );

      await conn.query(
        `INSERT INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'school_admin', ?, '[]', ?, 1, ?, ?)`,
        [
          adminId,
          schoolId,
          input.admin_username.trim(),
          input.admin_full_name.trim(),
          input.admin_email?.trim() || '',
          input.admin_position?.trim() || 'ผู้ดูแลระบบโรงเรียน',
          passwordHash,
          now,
          now,
        ]
      );
    });

    await initSchoolDb(schoolId, {
      schoolCode: input.school_code.trim(),
      schoolName: input.name.trim(),
      affiliation: input.affiliation?.trim() || '',
      subdistrict: input.subdistrict?.trim() || '',
      district: input.district?.trim() || '',
      province: input.province?.trim() || '',
      adminName: input.admin_full_name.trim(),
    });

    const school = (await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [schoolId]))!;
    const adminRow = (await queryOne<Omit<UserRecord, 'password_hash'>>(
      `SELECT id, school_id, username, full_name, email, role, position, assigned_class_ids, is_active, created_at, updated_at FROM users WHERE id = ?`,
      [adminId]
    ))!;

    return { school, adminUser: adminRow };
  } catch (err) {
    try {
      removeSchoolFolder(folderName);
    } catch {
      // ignore
    }
    throw err;
  }
}

export async function deleteSchoolAndFolder(schoolId: string): Promise<SchoolRecord> {
  const school = await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [schoolId]);
  if (!school) {
    throw new Error('ไม่พบข้อมูลโรงเรียน');
  }

  try {
    removeSchoolFolder(school.folder_name);
  } catch {
    // ignore
  }

  // Deleting school row cascades to users & all school tables via FK ON DELETE CASCADE
  await execSql(`DELETE FROM schools WHERE id = ?`, [schoolId]);
  return school;
}

export async function renameSchoolFolderAndDb(
  schoolId: string,
  rawNewFolderName: string,
  syncSlug = false
): Promise<{ school: SchoolRecord; oldFolderName: string }> {
  const existing = await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [schoolId]);
  if (!existing) {
    throw new Error('ไม่พบข้อมูลโรงเรียน');
  }

  const newFolder = validateSafeFolderName(rawNewFolderName);
  const oldFolder = existing.folder_name;

  const dupFolder = await queryOne<{ id: string }>(
    `SELECT id FROM schools WHERE LOWER(folder_name) = LOWER(?) AND id != ?`,
    [newFolder, schoolId]
  );
  if (dupFolder) {
    throw new Error(`ชื่อโฟลเดอร์ "${newFolder}" ถูกใช้งานโดยโรงเรียนอื่นแล้ว`);
  }

  const nextSlug = syncSlug
    ? await normalizeAndValidateSchoolSlug(newFolder, newFolder, schoolId)
    : existing.slug || newFolder.toLowerCase();

  if (newFolder === oldFolder) {
    if (syncSlug && nextSlug !== existing.slug) {
      await execSql(`UPDATE schools SET slug = ?, updated_at = ? WHERE id = ?`, [
        nextSlug,
        new Date().toISOString(),
        schoolId,
      ]);
    }
    const unchanged = (await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [
      schoolId,
    ]))!;
    return { school: unchanged, oldFolderName: oldFolder };
  }

  try {
    renameSchoolDir(oldFolder, newFolder);
  } catch {
    // allow logical rename if running on read-only serverless disk
  }

  try {
    const now = new Date().toISOString();
    await execSql(`UPDATE schools SET folder_name = ?, slug = ?, updated_at = ? WHERE id = ?`, [
      newFolder,
      nextSlug,
      now,
      schoolId,
    ]);
  } catch (err) {
    try {
      renameSchoolDir(newFolder, oldFolder);
    } catch {
      // ignore rollback error
    }
    throw err;
  }

  const updated = (await queryOne<SchoolRecord>(`SELECT * FROM schools WHERE id = ?`, [
    schoolId,
  ]))!;
  return { school: updated, oldFolderName: oldFolder };
}
