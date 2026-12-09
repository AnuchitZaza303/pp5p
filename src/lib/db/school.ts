import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { ensureSchoolFolders, getSchoolDbPath, getSchoolDir, ALLOWED_CATEGORIES } from '../storage';
import { DEFAULT_SUBJECTS_P6, THAI_MONTHS, UnitDefinition } from '../pp56-calc';

const globalForSchoolDb = globalThis as unknown as {
  __pp56SchoolDbs?: Map<string, DatabaseSync>;
};

function getPool(): Map<string, DatabaseSync> {
  if (!globalForSchoolDb.__pp56SchoolDbs) {
    globalForSchoolDb.__pp56SchoolDbs = new Map();
  }
  return globalForSchoolDb.__pp56SchoolDbs;
}

export function closeSchoolDb(folderName: string): void {
  const pool = getPool();
  const existing = pool.get(folderName);
  if (existing) {
    try {
      existing.close();
    } catch {
      // ignore
    }
    pool.delete(folderName);
  }
}

export function closeAllSchoolDbs(): void {
  const pool = getPool();
  for (const [k, db] of pool.entries()) {
    try {
      db.close();
    } catch {
      // ignore
    }
    pool.delete(k);
  }
}

export function getSchoolDb(folderName: string): DatabaseSync {
  const pool = getPool();
  const cached = pool.get(folderName);
  if (cached) return cached;

  ensureSchoolFolders(folderName);
  const dbPath = getSchoolDbPath(folderName);
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  createSchoolTables(db);
  pool.set(folderName, db);
  return db;
}

function createSchoolTables(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS school_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      school_code TEXT NOT NULL DEFAULT '',
      school_name TEXT NOT NULL DEFAULT '',
      affiliation TEXT NOT NULL DEFAULT '',
      subdistrict TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY,
      academic_year TEXT NOT NULL DEFAULT '2568',
      grade_level TEXT NOT NULL DEFAULT 'ประถมศึกษาปีที่ 6',
      room_name TEXT NOT NULL DEFAULT '1',
      school_open_date TEXT NOT NULL DEFAULT '2025-05-16',
      approval_day TEXT NOT NULL DEFAULT '31',
      approval_month TEXT NOT NULL DEFAULT 'มีนาคม',
      approval_year TEXT NOT NULL DEFAULT '2569',
      head_academic_name TEXT NOT NULL DEFAULT '',
      head_academic_position TEXT NOT NULL DEFAULT 'หัวหน้างานวิชาการ',
      deputy_director_name TEXT NOT NULL DEFAULT '',
      deputy_director_position TEXT NOT NULL DEFAULT 'รองผู้อำนวยการ',
      director_name TEXT NOT NULL DEFAULT '',
      director_position TEXT NOT NULL DEFAULT 'ผู้อำนวยการโรงเรียน',
      director_acting_note TEXT NOT NULL DEFAULT '',
      homeroom_teacher_1_name TEXT NOT NULL DEFAULT '',
      homeroom_teacher_1_pos TEXT NOT NULL DEFAULT 'ครู',
      homeroom_teacher_2_name TEXT NOT NULL DEFAULT '',
      homeroom_teacher_2_pos TEXT NOT NULL DEFAULT '',
      club_default_name TEXT NOT NULL DEFAULT '( Sudoku )',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      roll_no INTEGER NOT NULL,
      student_code TEXT NOT NULL DEFAULT '',
      national_id TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'ช',
      prefix TEXT NOT NULL DEFAULT 'เด็กชาย',
      first_name TEXT NOT NULL DEFAULT '',
      last_name TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      house_no TEXT NOT NULL DEFAULT '',
      moo TEXT NOT NULL DEFAULT '',
      road TEXT NOT NULL DEFAULT '-',
      subdistrict TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      postal_code TEXT NOT NULL DEFAULT '',
      father_prefix TEXT NOT NULL DEFAULT 'นาย',
      father_first_name TEXT NOT NULL DEFAULT '',
      father_last_name TEXT NOT NULL DEFAULT '',
      mother_prefix TEXT NOT NULL DEFAULT 'นาง',
      mother_first_name TEXT NOT NULL DEFAULT '',
      mother_last_name TEXT NOT NULL DEFAULT '',
      guardian_prefix TEXT NOT NULL DEFAULT '',
      guardian_first_name TEXT NOT NULL DEFAULT '',
      guardian_last_name TEXT NOT NULL DEFAULT '',
      guardian_relation TEXT NOT NULL DEFAULT 'มารดา',
      guardian_phone TEXT NOT NULL DEFAULT '',
      enrollment_status TEXT NOT NULL DEFAULT 'normal',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL,
      subject_code TEXT NOT NULL,
      subject_name TEXT NOT NULL,
      learning_area TEXT NOT NULL,
      hours_per_year INTEGER NOT NULL DEFAULT 80,
      subject_type TEXT NOT NULL DEFAULT 'พื้นฐาน',
      credits REAL NOT NULL DEFAULT 2,
      ratio_formative INTEGER NOT NULL DEFAULT 70,
      ratio_final INTEGER NOT NULL DEFAULT 30,
      teacher_name TEXT NOT NULL DEFAULT '',
      term1_units TEXT NOT NULL DEFAULT '[]',
      term2_units TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS attendance_months (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      month_code TEXT NOT NULL,
      term INTEGER NOT NULL,
      year_be TEXT NOT NULL,
      open_days TEXT NOT NULL DEFAULT '[]',
      UNIQUE(classroom_id, month_code)
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      month_code TEXT NOT NULL,
      day_num INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT '/',
      UNIQUE(classroom_id, student_id, month_code, day_num)
    );

    CREATE TABLE IF NOT EXISTS subject_scores (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      term1_unit_scores TEXT NOT NULL DEFAULT '{}',
      term1_final_score REAL,
      term2_unit_scores TEXT NOT NULL DEFAULT '{}',
      term2_final_score REAL,
      remedial_grade TEXT DEFAULT '',
      special_status TEXT DEFAULT '',
      UNIQUE(subject_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS reading_assessments (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      q1 INTEGER,
      q2 INTEGER,
      q3 INTEGER,
      q4 INTEGER,
      q5 INTEGER,
      note TEXT NOT NULL DEFAULT '',
      UNIQUE(classroom_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS characteristic_assessments (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      scores TEXT NOT NULL DEFAULT '{}',
      UNIQUE(classroom_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS activity_assessments (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      guidance TEXT NOT NULL DEFAULT 'ผ่าน',
      scout TEXT NOT NULL DEFAULT 'ผ่าน',
      club TEXT NOT NULL DEFAULT 'ผ่าน',
      club_name TEXT NOT NULL DEFAULT '',
      social_service TEXT NOT NULL DEFAULT 'ผ่าน',
      UNIQUE(classroom_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS school_files (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);
}

export function defaultUnits(prefix: string, count = 5): UnitDefinition[] {
  return Array.from({ length: count }, (_, idx) => ({
    key: `${prefix}_${idx + 1}`,
    label: `ตัวชี้วัด/หน่วยที่ ${idx + 1}`,
    maxScore: 20,
  }));
}

export function initClassroomDefaults(
  db: DatabaseSync,
  classroomId: string,
  academicYearBE = '2568'
) {
  const yearNum = Number(academicYearBE) || 2568;
  const insertSubject = db.prepare(`
    INSERT INTO subjects (id, classroom_id, sort_order, subject_code, subject_name, learning_area, hours_per_year, subject_type, credits, ratio_formative, ratio_final, teacher_name, term1_units, term2_units)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
  `);

  DEFAULT_SUBJECTS_P6.forEach((subj, i) => {
    insertSubject.run(
      crypto.randomUUID(),
      classroomId,
      i + 1,
      subj.subject_code,
      subj.subject_name,
      subj.learning_area,
      subj.hours_per_year,
      subj.subject_type,
      subj.hours_per_year / 40,
      subj.ratio_formative,
      subj.ratio_final,
      JSON.stringify(defaultUnits('t1', 5)),
      JSON.stringify(defaultUnits('t2', 5))
    );
  });

  const insertMonth = db.prepare(`
    INSERT OR IGNORE INTO attendance_months (id, classroom_id, month_code, term, year_be, open_days)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const m of THAI_MONTHS) {
    const yearBE = m.monthIndex <= 3 ? String(yearNum + 1) : String(yearNum);
    const ceYear = Number(yearBE) - 543;
    const daysInMonth = new Date(ceYear, m.monthIndex, 0).getDate();
    const openDays: number[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(ceYear, m.monthIndex - 1, d).getDay();
      if (dow !== 0 && dow !== 6) {
        // Default Mon-Fri as open days (May starts mid-month ~16th)
        if (m.code === 'พค' && d < 16) continue;
        openDays.push(d);
      }
    }
    insertMonth.run(crypto.randomUUID(), classroomId, m.code, m.term, yearBE, JSON.stringify(openDays));
  }
}

export function initSchoolDb(
  folderName: string,
  meta: {
    schoolCode: string;
    schoolName: string;
    affiliation: string;
    subdistrict: string;
    district: string;
    province: string;
    adminName: string;
  }
): string {
  const db = getSchoolDb(folderName);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT OR REPLACE INTO school_profile (id, school_code, school_name, affiliation, subdistrict, district, province, updated_at)
    VALUES (1, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    meta.schoolCode,
    meta.schoolName,
    meta.affiliation,
    meta.subdistrict,
    meta.district,
    meta.province,
    now
  );

  // Create default P.6 classroom so the school can immediately start using ปพ.5-6
  const existing = db.prepare(`SELECT id FROM classrooms LIMIT 1`).get() as { id: string } | undefined;
  if (existing) return existing.id;

  const classroomId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO classrooms (
      id, academic_year, grade_level, room_name, school_open_date,
      approval_day, approval_month, approval_year,
      head_academic_name, head_academic_position,
      director_name, director_position,
      homeroom_teacher_1_name, homeroom_teacher_1_pos,
      created_at, updated_at
    ) VALUES (?, '2568', 'ประถมศึกษาปีที่ 6', '1', '2025-05-16', '31', 'มีนาคม', '2569', '', 'หัวหน้างานวิชาการ', '', 'ผู้อำนวยการโรงเรียน', ?, 'ครูประจำชั้น', ?, ?)
  `).run(classroomId, meta.adminName, now, now);

  initClassroomDefaults(db, classroomId, '2568');
  return classroomId;
}

const INSPECTED_TABLES = [
  { name: 'school_profile', label: 'ข้อมูลพื้นฐานโรงเรียน' },
  { name: 'classrooms', label: 'ห้องเรียน / ปีการศึกษา' },
  { name: 'students', label: 'ทะเบียนนักเรียน' },
  { name: 'subjects', label: 'รายวิชาทั้งหมด' },
  { name: 'attendance_months', label: 'ตั้งค่าเวลาเรียนรายเดือน' },
  { name: 'attendance_records', label: 'บันทึกเวลาเรียนรายวัน' },
  { name: 'subject_scores', label: 'คะแนนรายวิชา' },
  { name: 'reading_assessments', label: 'การอ่าน คิดวิเคราะห์ เขียน' },
  { name: 'characteristic_assessments', label: 'คุณลักษณะอันพึงประสงค์' },
  { name: 'activity_assessments', label: 'กิจกรรมพัฒนาผู้เรียน' },
  { name: 'school_files', label: 'ทะเบียนไฟล์เอกสาร' },
] as const;

export interface SchoolDbInspection {
  dbPath: string;
  dbSizeBytes: number;
  integrity: string;
  journalMode: string;
  tables: Array<{ name: string; label: string; rows: number }>;
  totalRows: number;
}

export function inspectSchoolDatabase(folderName: string): SchoolDbInspection {
  const db = getSchoolDb(folderName);
  const dbPath = getSchoolDbPath(folderName);
  const dbSizeBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;

  const integrityRow = db.prepare('PRAGMA integrity_check').get() as
    | { integrity_check?: string }
    | undefined;
  const journalRow = db.prepare('PRAGMA journal_mode').get() as
    | { journal_mode?: string }
    | undefined;

  const tables = INSPECTED_TABLES.map((t) => {
    const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${t.name}`).get() as { cnt: number };
    return { name: t.name, label: t.label, rows: row?.cnt ?? 0 };
  });

  const totalRows = tables.reduce((sum, t) => sum + t.rows, 0);

  return {
    dbPath,
    dbSizeBytes,
    integrity: integrityRow?.integrity_check || 'unknown',
    journalMode: journalRow?.journal_mode || 'unknown',
    tables,
    totalRows,
  };
}

export function optimizeSchoolDatabase(folderName: string): SchoolDbInspection {
  const db = getSchoolDb(folderName);
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  db.exec('VACUUM;');
  return inspectSchoolDatabase(folderName);
}

export function repairSchoolFolders(folderName: string): string[] {
  const schoolDir = getSchoolDir(folderName);
  const created: string[] = [];
  if (!fs.existsSync(schoolDir)) {
    fs.mkdirSync(schoolDir, { recursive: true });
    created.push(schoolDir);
  }
  for (const cat of ALLOWED_CATEGORIES) {
    const sub = path.join(schoolDir, cat);
    if (!fs.existsSync(sub)) {
      fs.mkdirSync(sub, { recursive: true });
      created.push(cat);
    }
  }
  getSchoolDb(folderName);
  return created;
}

export function createSchoolDbSnapshotBuffer(folderName: string): Buffer {
  const db = getSchoolDb(folderName);
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  const tmpFile = path.join(os.tmpdir(), `pp56-snap-${crypto.randomUUID()}.db`);
  try {
    const escaped = tmpFile.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
    return fs.readFileSync(tmpFile);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.rmSync(tmpFile, { force: true });
    }
  }
}

export function resetSchoolDatabase(
  folderName: string,
  meta: {
    schoolCode: string;
    schoolName: string;
    affiliation: string;
    subdistrict: string;
    district: string;
    province: string;
    adminName: string;
  }
): SchoolDbInspection {
  closeSchoolDb(folderName);
  const dbPath = getSchoolDbPath(folderName);
  for (const suffix of ['', '-wal', '-shm']) {
    const target = dbPath + suffix;
    if (fs.existsSync(target)) {
      fs.rmSync(target, { force: true });
    }
  }
  initSchoolDb(folderName, meta);
  return inspectSchoolDatabase(folderName);
}
