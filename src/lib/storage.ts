import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type FileCategory = 'uploads' | 'exports' | 'documents';

export const ALLOWED_CATEGORIES: readonly FileCategory[] = ['uploads', 'exports', 'documents'] as const;

let cachedDefaultStorageRoot: string | null = null;

export function getStorageRoot(): string {
  if (process.env.APP_STORAGE_DIR) {
    return path.resolve(process.env.APP_STORAGE_DIR);
  }
  if (cachedDefaultStorageRoot) {
    return cachedDefaultStorageRoot;
  }
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    cachedDefaultStorageRoot = path.join(os.tmpdir(), 'pp56-storage');
    return cachedDefaultStorageRoot;
  }

  const localRoot = path.join(process.cwd(), 'storage');
  try {
    fs.mkdirSync(localRoot, { recursive: true });
    fs.accessSync(localRoot, fs.constants.W_OK);
    cachedDefaultStorageRoot = path.resolve(localRoot);
  } catch {
    cachedDefaultStorageRoot = path.join(os.tmpdir(), 'pp56-storage');
  }
  return cachedDefaultStorageRoot;
}

export function getSchoolsRoot(): string {
  return path.join(getStorageRoot(), 'schools');
}

export function getBrandingDir(): string {
  const dir = path.join(getStorageRoot(), 'branding');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveSafeBrandingFile(filename: string): string {
  const dir = getBrandingDir();
  const baseName = path.basename(filename);
  if (!baseName || baseName === '.' || baseName === '..' || baseName !== filename) {
    throw new Error('Invalid branding filename');
  }
  const resolved = path.resolve(dir, baseName);
  if (!resolved.startsWith(dir + path.sep)) {
    throw new Error('Path traversal detected for branding file');
  }
  return resolved;
}

export function getSystemDbPath(): string {
  const root = getStorageRoot();
  fs.mkdirSync(root, { recursive: true });
  return path.join(root, 'system.db');
}

export function buildSchoolFolderName(schoolCode: string, schoolId: string): string {
  const safeCode = schoolCode.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'school';
  const shortId = schoolId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  return `school_${safeCode}_${shortId}`;
}

export function getSchoolDir(folderName: string): string {
  if (!folderName || !/^[a-zA-Z0-9_-]+$/.test(folderName)) {
    throw new Error(`Invalid school folder name: ${folderName}`);
  }
  const schoolsRoot = getSchoolsRoot();
  const resolved = path.resolve(schoolsRoot, folderName);
  if (!resolved.startsWith(schoolsRoot + path.sep)) {
    throw new Error('Path traversal detected for school directory');
  }
  return resolved;
}

export function getSchoolDbPath(folderName: string): string {
  return path.join(getSchoolDir(folderName), 'school.db');
}

export function getSchoolCategoryDir(folderName: string, category: FileCategory): string {
  if (!ALLOWED_CATEGORIES.includes(category)) {
    throw new Error(`Invalid file category: ${category}`);
  }
  return path.join(getSchoolDir(folderName), category);
}

export function resolveSafeSchoolFile(folderName: string, category: FileCategory, filename: string): string {
  const catDir = getSchoolCategoryDir(folderName, category);
  const baseName = path.basename(filename);
  if (!baseName || baseName === '.' || baseName === '..' || baseName !== filename) {
    throw new Error('Invalid filename');
  }
  const resolved = path.resolve(catDir, baseName);
  if (!resolved.startsWith(catDir + path.sep)) {
    throw new Error('Path traversal detected for file');
  }
  return resolved;
}

export function ensureSchoolFolders(folderName: string): string {
  fs.mkdirSync(getSchoolsRoot(), { recursive: true });
  const schoolDir = getSchoolDir(folderName);
  fs.mkdirSync(schoolDir, { recursive: true });
  for (const cat of ALLOWED_CATEGORIES) {
    fs.mkdirSync(path.join(schoolDir, cat), { recursive: true });
  }
  return schoolDir;
}

export function validateSafeFolderName(raw: string): string {
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,63}$/.test(trimmed)) {
    throw new Error(
      'ชื่อโฟลเดอร์ต้องใช้ตัวอักษรภาษาอังกฤษ (a-z, A-Z), ตัวเลข (0-9), _ หรือ - ยาว 2–64 ตัวอักษร'
    );
  }
  return trimmed;
}

export function renameSchoolDir(oldFolderName: string, newFolderName: string): string {
  const safeNew = validateSafeFolderName(newFolderName);
  const oldDir = getSchoolDir(oldFolderName);
  const newDir = getSchoolDir(safeNew);
  if (oldDir === newDir) return newDir;
  if (fs.existsSync(newDir)) {
    throw new Error(`มีโฟลเดอร์ชื่อ "${safeNew}" อยู่บนระบบแล้ว`);
  }
  fs.mkdirSync(getSchoolsRoot(), { recursive: true });
  if (fs.existsSync(oldDir)) {
    fs.renameSync(oldDir, newDir);
  } else {
    ensureSchoolFolders(safeNew);
  }
  return newDir;
}

export function removeSchoolFolder(folderName: string): void {
  const schoolDir = getSchoolDir(folderName);
  if (fs.existsSync(schoolDir)) {
    fs.rmSync(schoolDir, { recursive: true, force: true });
  }
}

export interface FolderStats {
  folderPath: string;
  exists: boolean;
  totalFiles: number;
  totalBytes: number;
  byCategory: Record<FileCategory, { files: number; bytes: number }>;
  dbSizeBytes: number;
}

export function getSchoolFolderStats(folderName: string): FolderStats {
  const schoolDir = getSchoolDir(folderName);
  const empty: FolderStats = {
    folderPath: schoolDir,
    exists: false,
    totalFiles: 0,
    totalBytes: 0,
    byCategory: {
      uploads: { files: 0, bytes: 0 },
      exports: { files: 0, bytes: 0 },
      documents: { files: 0, bytes: 0 },
    },
    dbSizeBytes: 0,
  };
  if (!fs.existsSync(schoolDir)) return empty;

  empty.exists = true;
  const dbPath = getSchoolDbPath(folderName);
  if (fs.existsSync(dbPath)) {
    empty.dbSizeBytes = fs.statSync(dbPath).size;
    empty.totalBytes += empty.dbSizeBytes;
  }

  for (const cat of ALLOWED_CATEGORIES) {
    const catDir = path.join(schoolDir, cat);
    if (!fs.existsSync(catDir)) continue;
    const entries = fs.readdirSync(catDir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isFile()) {
        const size = fs.statSync(path.join(catDir, ent.name)).size;
        empty.byCategory[cat].files += 1;
        empty.byCategory[cat].bytes += size;
        empty.totalFiles += 1;
        empty.totalBytes += size;
      }
    }
  }
  return empty;
}
