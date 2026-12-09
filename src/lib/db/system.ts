import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  buildSchoolFolderName,
  ensureSchoolFolders,
  getSchoolDir,
  getSystemDbPath,
  removeSchoolFolder,
  renameSchoolDir,
  validateSafeFolderName,
} from '../storage';
import fs from 'node:fs';
import { closeSchoolDb, getSchoolDb, initSchoolDb } from './school';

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
  updated_at: string;
}

const globalForDb = globalThis as unknown as {
  __pp56SystemDb?: DatabaseSync;
  __pp56SystemDbPath?: string;
};

export function getSystemDb(): DatabaseSync {
  const dbPath = getSystemDbPath();
  if (globalForDb.__pp56SystemDb && globalForDb.__pp56SystemDbPath === dbPath) {
    return globalForDb.__pp56SystemDb;
  }
  if (globalForDb.__pp56SystemDb) {
    try {
      globalForDb.__pp56SystemDb.close();
    } catch {
      // ignore
    }
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id TEXT PRIMARY KEY,
      school_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      folder_name TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE,
      affiliation TEXT NOT NULL DEFAULT '',
      subdistrict TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      school_id TEXT REFERENCES schools(id) ON DELETE CASCADE,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL,
      position TEXT NOT NULL DEFAULT '',
      assigned_class_ids TEXT NOT NULL DEFAULT '[]',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_username TEXT,
      actor_role TEXT,
      school_id TEXT,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      site_name TEXT NOT NULL DEFAULT 'PP56 CORE',
      site_subtitle TEXT NOT NULL DEFAULT 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
      logo_filename TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
  `);

  globalForDb.__pp56SystemDb = db;
  globalForDb.__pp56SystemDbPath = dbPath;

  ensureDefaultSuperAdmin(db);
  ensureDefaultSiteSettings(db);
  ensureSchoolSlugSchema(db);
  return db;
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

export function ensureSchoolSlugSchema(db: DatabaseSync) {
  const cols = db.prepare(`PRAGMA table_info(schools)`).all() as Array<{ name: string }>;
  const isNewCol = !cols.some((c) => c.name === 'slug');
  if (isNewCol) {
    db.exec(`ALTER TABLE schools ADD COLUMN slug TEXT`);
    db.prepare(`UPDATE schools SET slug = 'sadang_schools' WHERE school_code = '1014310057' AND slug IS NULL`).run();
  }
  const missing = db
    .prepare(`SELECT id, folder_name FROM schools WHERE slug IS NULL OR TRIM(slug) = ''`)
    .all() as Array<{ id: string; folder_name: string }>;
  if (missing.length > 0) {
    const upd = db.prepare(`UPDATE schools SET slug = ? WHERE id = ?`);
    for (const row of missing) {
      upd.run(row.folder_name.toLowerCase(), row.id);
    }
  }
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_schools_slug ON schools(slug)`);
}

export function normalizeAndValidateSchoolSlug(
  db: DatabaseSync,
  rawSlug: string | undefined,
  fallbackFolderName: string,
  excludeSchoolId?: string
): string {
  ensureSchoolSlugSchema(db);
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
    ? db.prepare(`SELECT id FROM schools WHERE slug = ? AND id != ?`).get(candidate, excludeSchoolId)
    : db.prepare(`SELECT id FROM schools WHERE slug = ?`).get(candidate);
  if (dup) {
    throw new Error(`ลิงก์ "/${candidate}" ถูกใช้งานโดยโรงเรียนอื่นแล้ว`);
  }
  return candidate;
}

export function getSchoolBySlug(slug: string): SchoolRecord | undefined {
  const db = getSystemDb();
  ensureSchoolSlugSchema(db);
  const key = slug.trim();
  return db
    .prepare(
      `SELECT * FROM schools WHERE LOWER(slug) = LOWER(?) OR LOWER(folder_name) = LOWER(?) LIMIT 1`
    )
    .get(key, key) as unknown as SchoolRecord | undefined;
}

function ensureDefaultSiteSettings(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      site_name TEXT NOT NULL DEFAULT 'PP56 CORE',
      site_subtitle TEXT NOT NULL DEFAULT 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
      logo_filename TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
  `);
  const row = db.prepare(`SELECT id FROM site_settings WHERE id = 1`).get();
  if (!row) {
    db.prepare(`
      INSERT INTO site_settings (id, site_name, site_subtitle, logo_filename, updated_at)
      VALUES (1, 'PP56 CORE', 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์', '', ?)
    `).run(new Date().toISOString());
  }
}

export function getSiteSettings(): SiteSettingsRecord & { logo_url: string } {
  const db = getSystemDb();
  ensureDefaultSiteSettings(db);
  const row = db.prepare(`SELECT * FROM site_settings WHERE id = 1`).get() as unknown as SiteSettingsRecord;
  return {
    ...row,
    logo_url: row.logo_filename
      ? `/api/site-settings/logo?v=${encodeURIComponent(row.updated_at)}`
      : '',
  };
}

export function updateSiteSettings(input: {
  site_name?: string;
  site_subtitle?: string;
  logo_filename?: string;
}): SiteSettingsRecord & { logo_url: string } {
  const db = getSystemDb();
  const current = getSiteSettings();
  const now = new Date().toISOString();
  const site_name =
    input.site_name !== undefined ? input.site_name.trim() || 'PP56 CORE' : current.site_name;
  const site_subtitle =
    input.site_subtitle !== undefined ? input.site_subtitle.trim() : current.site_subtitle;
  const logo_filename =
    input.logo_filename !== undefined ? input.logo_filename : current.logo_filename;

  db.prepare(`
    UPDATE site_settings
    SET site_name = ?, site_subtitle = ?, logo_filename = ?, updated_at = ?
    WHERE id = 1
  `).run(site_name, site_subtitle, logo_filename, now);

  return getSiteSettings();
}

function ensureDefaultSuperAdmin(db: DatabaseSync) {
  const row = db.prepare(`SELECT id FROM users WHERE role = 'super_admin' LIMIT 1`).get() as
    | { id: string }
    | undefined;
  if (!row) {
    const now = new Date().toISOString();
    const id = '00000000-0000-4000-8000-000000000001';
    const hash = bcrypt.hashSync('admin1234', 10);
    db.prepare(`
      INSERT OR IGNORE INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
      VALUES (?, NULL, 'superadmin', 'ผู้ดูแลระบบกลาง (Super Admin)', 'superadmin@pp56.local', 'super_admin', 'ผู้ดูแลระบบส่วนกลาง', '[]', ?, 1, ?, ?)
    `).run(id, hash, now, now);
  }
}

export function writeAuditLog(params: {
  actorId?: string | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  schoolId?: string | null;
  action: string;
  details?: string;
}) {
  const db = getSystemDb();
  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, actor_username, actor_role, school_id, action, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    params.actorId ?? null,
    params.actorUsername ?? null,
    params.actorRole ?? null,
    params.schoolId ?? null,
    params.action,
    params.details ?? '',
    new Date().toISOString()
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

export function registerSchoolWithAdmin(input: RegisterSchoolInput): {
  school: SchoolRecord;
  adminUser: Omit<UserRecord, 'password_hash'>;
} {
  const db = getSystemDb();
  const schoolId = input.id?.trim() || crypto.randomUUID();
  const folderName =
    input.folder_name && input.folder_name.trim()
      ? validateSafeFolderName(input.folder_name)
      : buildSchoolFolderName(input.school_code, schoolId);
  const dupFolder = db
    .prepare(`SELECT id FROM schools WHERE LOWER(folder_name) = LOWER(?)`)
    .get(folderName);
  if (dupFolder || fs.existsSync(getSchoolDir(folderName))) {
    throw new Error(`ชื่อโฟลเดอร์ "${folderName}" ถูกใช้งานแล้ว`);
  }
  const slug = normalizeAndValidateSchoolSlug(db, input.slug, folderName);
  const now = new Date().toISOString();

  // Check uniqueness before creating folders
  const existingSchool = db
    .prepare(`SELECT id FROM schools WHERE school_code = ?`)
    .get(input.school_code.trim());
  if (existingSchool) {
    throw new Error('รหัสโรงเรียนนี้ถูกลงทะเบียนในระบบแล้ว');
  }
  const existingUser = db
    .prepare(`SELECT id FROM users WHERE username = ?`)
    .get(input.admin_username.trim());
  if (existingUser) {
    throw new Error('ชื่อผู้ใช้งาน (Username) ของแอดมินโรงเรียนนี้ถูกใช้งานแล้ว');
  }

  // 1. Create isolated folder structure + initialize isolated school.db
  ensureSchoolFolders(folderName);
  try {
    initSchoolDb(folderName, {
      schoolCode: input.school_code.trim(),
      schoolName: input.name.trim(),
      affiliation: input.affiliation?.trim() || '',
      subdistrict: input.subdistrict?.trim() || '',
      district: input.district?.trim() || '',
      province: input.province?.trim() || '',
      adminName: input.admin_full_name.trim(),
    });

    // 2. Insert school and school_admin atomically in central DB
    const adminId = input.admin_id?.trim() || crypto.randomUUID();
    const passwordHash = bcrypt.hashSync(input.admin_password, 10);

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO schools (id, school_code, name, folder_name, slug, affiliation, subdistrict, district, province, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
      `).run(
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
        now
      );

      db.prepare(`
        INSERT INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'school_admin', ?, '[]', ?, 1, ?, ?)
      `).run(
        adminId,
        schoolId,
        input.admin_username.trim(),
        input.admin_full_name.trim(),
        input.admin_email?.trim() || '',
        input.admin_position?.trim() || 'ผู้ดูแลระบบโรงเรียน',
        passwordHash,
        now,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const school = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(schoolId) as unknown as SchoolRecord;
    const adminRow = db
      .prepare(`SELECT id, school_id, username, full_name, email, role, position, assigned_class_ids, is_active, created_at, updated_at FROM users WHERE id = ?`)
      .get(adminId) as unknown as Omit<UserRecord, 'password_hash'>;

    return { school, adminUser: adminRow };
  } catch (err) {
    // Rollback created folder if DB registration failed
    closeSchoolDb(folderName);
    removeSchoolFolder(folderName);
    throw err;
  }
}

export function deleteSchoolAndFolder(schoolId: string): SchoolRecord {
  const db = getSystemDb();
  const school = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(schoolId) as unknown as
    | SchoolRecord
    | undefined;
  if (!school) {
    throw new Error('ไม่พบข้อมูลโรงเรียน');
  }

  // Close isolated SQLite connection first, then remove entire isolated school folder
  closeSchoolDb(school.folder_name);
  removeSchoolFolder(school.folder_name);

  // Delete school and cascading users in central DB
  db.prepare(`DELETE FROM schools WHERE id = ?`).run(schoolId);
  return school;
}

export function renameSchoolFolderAndDb(
  schoolId: string,
  rawNewFolderName: string,
  syncSlug = false
): { school: SchoolRecord; oldFolderName: string } {
  const db = getSystemDb();
  ensureSchoolSlugSchema(db);

  const existing = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(schoolId) as unknown as
    | SchoolRecord
    | undefined;
  if (!existing) {
    throw new Error('ไม่พบข้อมูลโรงเรียน');
  }

  const newFolder = validateSafeFolderName(rawNewFolderName);
  const oldFolder = existing.folder_name;

  const dupFolder = db
    .prepare(`SELECT id FROM schools WHERE LOWER(folder_name) = LOWER(?) AND id != ?`)
    .get(newFolder, schoolId);
  if (dupFolder) {
    throw new Error(`ชื่อโฟลเดอร์ "${newFolder}" ถูกใช้งานโดยโรงเรียนอื่นแล้ว`);
  }

  const nextSlug = syncSlug
    ? normalizeAndValidateSchoolSlug(db, newFolder, newFolder, schoolId)
    : existing.slug || newFolder.toLowerCase();

  if (newFolder === oldFolder) {
    if (syncSlug && nextSlug !== existing.slug) {
      db.prepare(`UPDATE schools SET slug = ?, updated_at = ? WHERE id = ?`).run(
        nextSlug,
        new Date().toISOString(),
        schoolId
      );
    }
    const unchanged = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(schoolId) as unknown as SchoolRecord;
    return { school: unchanged, oldFolderName: oldFolder };
  }

  // Flush WAL and close cached SQLite handle before renaming directory on disk
  try {
    const sDb = getSchoolDb(oldFolder);
    sDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // ignore if db not yet created
  }
  closeSchoolDb(oldFolder);

  renameSchoolDir(oldFolder, newFolder);
  try {
    const now = new Date().toISOString();
    db.prepare(`UPDATE schools SET folder_name = ?, slug = ?, updated_at = ? WHERE id = ?`).run(
      newFolder,
      nextSlug,
      now,
      schoolId
    );
    // Re-open on new path to verify SQLite handle works immediately
    getSchoolDb(newFolder);
  } catch (err) {
    closeSchoolDb(newFolder);
    try {
      renameSchoolDir(newFolder, oldFolder);
    } catch {
      // ignore rollback error
    }
    throw err;
  }

  const updated = db.prepare(`SELECT * FROM schools WHERE id = ?`).get(schoolId) as unknown as SchoolRecord;
  return { school: updated, oldFolderName: oldFolder };
}
