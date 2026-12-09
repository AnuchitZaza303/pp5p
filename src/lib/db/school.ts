import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ALLOWED_CATEGORIES, getSchoolDir } from '../storage';
import { DEFAULT_SUBJECTS_P6, THAI_MONTHS, UnitDefinition } from '../pp56-calc';
import { execSql, queryOne, queryRows } from './mysql';

export function defaultUnits(prefix: string, count = 5): UnitDefinition[] {
  return Array.from({ length: count }, (_, idx) => ({
    key: `${prefix}_${idx + 1}`,
    label: `ตัวชี้วัด/หน่วยที่ ${idx + 1}`,
    maxScore: 20,
  }));
}

export async function initClassroomDefaults(
  schoolId: string,
  classroomId: string,
  academicYearBE = '2568'
): Promise<void> {
  const yearNum = Number(academicYearBE) || 2568;

  for (let i = 0; i < DEFAULT_SUBJECTS_P6.length; i++) {
    const subj = DEFAULT_SUBJECTS_P6[i];
    await execSql(
      `INSERT INTO subjects (id, school_id, classroom_id, sort_order, subject_code, subject_name, learning_area, hours_per_year, subject_type, credits, ratio_formative, ratio_final, teacher_name, term1_units, term2_units)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`,
      [
        crypto.randomUUID(),
        schoolId,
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
        JSON.stringify(defaultUnits('t2', 5)),
      ]
    );
  }

  for (const m of THAI_MONTHS) {
    const yearBE = m.monthIndex <= 3 ? String(yearNum + 1) : String(yearNum);
    const ceYear = Number(yearBE) - 543;
    const daysInMonth = new Date(ceYear, m.monthIndex, 0).getDate();
    const openDays: number[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(ceYear, m.monthIndex - 1, d).getDay();
      if (dow !== 0 && dow !== 6) {
        if (m.code === 'พค' && d < 16) continue;
        openDays.push(d);
      }
    }
    await execSql(
      `INSERT IGNORE INTO attendance_months (id, school_id, classroom_id, month_code, term, year_be, open_days)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), schoolId, classroomId, m.code, m.term, yearBE, JSON.stringify(openDays)]
    );
  }
}

export async function initSchoolDb(
  schoolId: string,
  meta: {
    schoolCode: string;
    schoolName: string;
    affiliation: string;
    subdistrict: string;
    district: string;
    province: string;
    adminName: string;
  }
): Promise<string> {
  const now = new Date().toISOString();

  await execSql(
    `INSERT INTO school_profile (school_id, school_code, school_name, affiliation, subdistrict, district, province, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       school_code = VALUES(school_code),
       school_name = VALUES(school_name),
       affiliation = VALUES(affiliation),
       subdistrict = VALUES(subdistrict),
       district = VALUES(district),
       province = VALUES(province),
       updated_at = VALUES(updated_at)`,
    [
      schoolId,
      meta.schoolCode,
      meta.schoolName,
      meta.affiliation,
      meta.subdistrict,
      meta.district,
      meta.province,
      now,
    ]
  );

  const existing = await queryOne<{ id: string }>(
    `SELECT id FROM classrooms WHERE school_id = ? LIMIT 1`,
    [schoolId]
  );
  if (existing) return existing.id;

  const classroomId = crypto.randomUUID();
  await execSql(
    `INSERT INTO classrooms (
      id, school_id, academic_year, grade_level, room_name, school_open_date,
      approval_day, approval_month, approval_year,
      head_academic_name, head_academic_position,
      director_name, director_position,
      homeroom_teacher_1_name, homeroom_teacher_1_pos,
      created_at, updated_at
    ) VALUES (?, ?, '2568', 'ประถมศึกษาปีที่ 6', '1', '2025-05-16', '31', 'มีนาคม', '2569', '', 'หัวหน้างานวิชาการ', '', 'ผู้อำนวยการโรงเรียน', ?, 'ครูประจำชั้น', ?, ?)`,
    [classroomId, schoolId, meta.adminName, now, now]
  );

  await initClassroomDefaults(schoolId, classroomId, '2568');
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

export async function inspectSchoolDatabase(
  schoolId: string,
  folderName: string
): Promise<SchoolDbInspection> {
  const versionRow = await queryOne<{ ver: string }>(`SELECT VERSION() AS ver`);
  const tables: Array<{ name: string; label: string; rows: number }> = [];

  let totalBytes = 0;
  for (const t of INSPECTED_TABLES) {
    const row = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM ${t.name} WHERE school_id = ?`,
      [schoolId]
    );
    tables.push({ name: t.name, label: t.label, rows: Number(row?.cnt ?? 0) });
  }

  const fileSumRow = await queryOne<{ bytes: number }>(
    `SELECT COALESCE(SUM(size_bytes), 0) AS bytes FROM school_files WHERE school_id = ?`,
    [schoolId]
  );
  totalBytes = Number(fileSumRow?.bytes ?? 0);

  const totalRows = tables.reduce((sum, t) => sum + t.rows, 0);

  return {
    dbPath: `mysql://${folderName} (school_id=${schoolId})`,
    dbSizeBytes: totalBytes,
    integrity: 'ok',
    journalMode: `MySQL / ${versionRow?.ver || 'InnoDB'}`,
    tables,
    totalRows,
  };
}

export async function optimizeSchoolDatabase(
  schoolId: string,
  folderName: string
): Promise<SchoolDbInspection> {
  for (const t of INSPECTED_TABLES) {
    await execSql(`ANALYZE TABLE ${t.name}`);
  }
  return inspectSchoolDatabase(schoolId, folderName);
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
  return created;
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (Buffer.isBuffer(val)) return `0x${val.toString('hex')}`;
  const s = String(val)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');
  return `'${s}'`;
}

export async function createSchoolSqlBackupBuffer(
  schoolId: string,
  schoolCode: string
): Promise<Buffer> {
  const lines: string[] = [
    `-- Thai PP.5-6 MySQL Backup for school_id=${schoolId} (code=${schoolCode})`,
    `-- Generated at ${new Date().toISOString()}`,
    `SET FOREIGN_KEY_CHECKS=0;`,
    '',
  ];

  for (const t of INSPECTED_TABLES) {
    // Omit raw binary file_data blob column if very large or keep full columns cleanly
    const rows = await queryRows<Record<string, unknown>>(
      `SELECT * FROM ${t.name} WHERE school_id = ?`,
      [schoolId]
    );
    lines.push(`-- Table: ${t.name} (${rows.length} rows)`);
    for (const r of rows) {
      const cols = Object.keys(r);
      const vals = cols.map((c) => sqlLiteral(r[c]));
      lines.push(
        `INSERT INTO \`${t.name}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES (${vals.join(', ')});`
      );
    }
    lines.push('');
  }

  lines.push('SET FOREIGN_KEY_CHECKS=1;');
  return Buffer.from(lines.join('\n'), 'utf8');
}

export async function resetSchoolDatabase(
  schoolId: string,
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
): Promise<SchoolDbInspection> {
  // Deleting classrooms & school_files cascades to students, subjects, scores, attendance, assessments
  await execSql(`DELETE FROM school_files WHERE school_id = ?`, [schoolId]);
  await execSql(`DELETE FROM classrooms WHERE school_id = ?`, [schoolId]);
  await execSql(`DELETE FROM school_profile WHERE school_id = ?`, [schoolId]);

  await initSchoolDb(schoolId, meta);
  return inspectSchoolDatabase(schoolId, folderName);
}
