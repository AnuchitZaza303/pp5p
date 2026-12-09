import mysql, { Pool, PoolConnection, PoolOptions, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const globalForMysql = globalThis as unknown as {
  __pp56MysqlPool?: Pool;
  __pp56MysqlUriKey?: string;
  __pp56MysqlInitPromise?: Promise<void>;
  __pp56MysqlInitKey?: string;
};

function resolveMysqlConfig(): { uriKey: string; dbName: string; poolOpts: PoolOptions; adminOpts: PoolOptions } {
  const urlStr = process.env.MYSQL_URL || process.env.DATABASE_URL || '';
  if (urlStr) {
    const parsed = new URL(urlStr);
    const dbName = parsed.pathname.replace(/^\/+/, '') || process.env.MYSQL_DATABASE || 'pp56_core';
    const sslMode = parsed.searchParams.get('ssl-mode') || parsed.searchParams.get('ssl');
    const useSsl =
      process.env.MYSQL_SSL === 'true' ||
      (sslMode !== null && sslMode.toLowerCase() !== 'false' && sslMode.toLowerCase() !== 'disabled');

    const baseOpts: PoolOptions = {
      host: parsed.hostname || '127.0.0.1',
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username || 'root'),
      password: decodeURIComponent(parsed.password || ''),
      waitForConnections: true,
      connectionLimit: Number(process.env.MYSQL_POOL_LIMIT || 10),
      queueLimit: 0,
      charset: 'utf8mb4',
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
    return {
      uriKey: `${baseOpts.host}:${baseOpts.port}/${dbName}`,
      dbName,
      poolOpts: { ...baseOpts, database: dbName },
      adminOpts: baseOpts,
    };
  }

  const host = process.env.MYSQL_HOST || '127.0.0.1';
  const port = Number(process.env.MYSQL_PORT || 3306);
  const user = process.env.MYSQL_USER || 'root';
  const password = process.env.MYSQL_PASSWORD || '';
  const dbName = process.env.MYSQL_DATABASE || 'pp56_core';
  const useSsl = process.env.MYSQL_SSL === 'true';

  const baseOpts: PoolOptions = {
    host,
    port,
    user,
    password,
    waitForConnections: true,
    connectionLimit: Number(process.env.MYSQL_POOL_LIMIT || 10),
    queueLimit: 0,
    charset: 'utf8mb4',
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };

  return {
    uriKey: `${host}:${port}/${dbName}`,
    dbName,
    poolOpts: { ...baseOpts, database: dbName },
    adminOpts: baseOpts,
  };
}

export function getMysqlDatabaseName(): string {
  return resolveMysqlConfig().dbName;
}

export async function closeMysqlPool(): Promise<void> {
  if (globalForMysql.__pp56MysqlPool) {
    try {
      await globalForMysql.__pp56MysqlPool.end();
    } catch {
      // ignore
    }
  }
  globalForMysql.__pp56MysqlPool = undefined;
  globalForMysql.__pp56MysqlUriKey = undefined;
  globalForMysql.__pp56MysqlInitPromise = undefined;
  globalForMysql.__pp56MysqlInitKey = undefined;
}

export async function getRawMysqlPool(): Promise<Pool> {
  const cfg = resolveMysqlConfig();
  if (globalForMysql.__pp56MysqlPool && globalForMysql.__pp56MysqlUriKey === cfg.uriKey) {
    return globalForMysql.__pp56MysqlPool;
  }
  if (globalForMysql.__pp56MysqlPool) {
    await closeMysqlPool();
  }

  // Create database if permitted (skipped gracefully if hosted DB pre-created it)
  try {
    const adminConn = await mysql.createConnection(cfg.adminOpts);
    try {
      const safeDb = cfg.dbName.replace(/[^a-zA-Z0-9_-]/g, '');
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${safeDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } finally {
      await adminConn.end();
    }
  } catch {
    // Ignore if user lacks CREATE DATABASE privilege on managed cloud MySQL
  }

  const pool = mysql.createPool(cfg.poolOpts);
  globalForMysql.__pp56MysqlPool = pool;
  globalForMysql.__pp56MysqlUriKey = cfg.uriKey;
  return pool;
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS schools (
    id VARCHAR(64) PRIMARY KEY,
    school_code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    folder_name VARCHAR(128) NOT NULL UNIQUE,
    slug VARCHAR(128) UNIQUE,
    affiliation VARCHAR(255) NOT NULL DEFAULT '',
    subdistrict VARCHAR(128) NOT NULL DEFAULT '',
    district VARCHAR(128) NOT NULL DEFAULT '',
    province VARCHAR(128) NOT NULL DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NULL,
    username VARCHAR(128) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL DEFAULT '',
    role VARCHAR(32) NOT NULL,
    position VARCHAR(255) NOT NULL DEFAULT '',
    assigned_class_ids LONGTEXT NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active TINYINT NOT NULL DEFAULT 1,
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    CONSTRAINT fk_users_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    actor_id VARCHAR(64) NULL,
    actor_username VARCHAR(128) NULL,
    actor_role VARCHAR(32) NULL,
    school_id VARCHAR(64) NULL,
    action VARCHAR(64) NOT NULL,
    details TEXT NOT NULL,
    created_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS site_settings (
    id INT PRIMARY KEY,
    site_name VARCHAR(255) NOT NULL DEFAULT 'PP56 CORE',
    site_subtitle VARCHAR(255) NOT NULL DEFAULT 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์',
    logo_filename VARCHAR(255) NOT NULL DEFAULT '',
    logo_mime VARCHAR(128) NOT NULL DEFAULT '',
    logo_data MEDIUMBLOB NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS school_profile (
    school_id VARCHAR(64) PRIMARY KEY,
    school_code VARCHAR(64) NOT NULL DEFAULT '',
    school_name VARCHAR(255) NOT NULL DEFAULT '',
    affiliation VARCHAR(255) NOT NULL DEFAULT '',
    subdistrict VARCHAR(128) NOT NULL DEFAULT '',
    district VARCHAR(128) NOT NULL DEFAULT '',
    province VARCHAR(128) NOT NULL DEFAULT '',
    updated_at VARCHAR(64) NOT NULL,
    CONSTRAINT fk_sp_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS classrooms (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    academic_year VARCHAR(16) NOT NULL DEFAULT '2568',
    grade_level VARCHAR(128) NOT NULL DEFAULT 'ประถมศึกษาปีที่ 6',
    room_name VARCHAR(64) NOT NULL DEFAULT '1',
    school_open_date VARCHAR(32) NOT NULL DEFAULT '2025-05-16',
    approval_day VARCHAR(16) NOT NULL DEFAULT '31',
    approval_month VARCHAR(32) NOT NULL DEFAULT 'มีนาคม',
    approval_year VARCHAR(16) NOT NULL DEFAULT '2569',
    head_academic_name VARCHAR(255) NOT NULL DEFAULT '',
    head_academic_position VARCHAR(255) NOT NULL DEFAULT 'หัวหน้างานวิชาการ',
    deputy_director_name VARCHAR(255) NOT NULL DEFAULT '',
    deputy_director_position VARCHAR(255) NOT NULL DEFAULT 'รองผู้อำนวยการ',
    director_name VARCHAR(255) NOT NULL DEFAULT '',
    director_position VARCHAR(255) NOT NULL DEFAULT 'ผู้อำนวยการโรงเรียน',
    director_acting_note VARCHAR(255) NOT NULL DEFAULT '',
    homeroom_teacher_1_name VARCHAR(255) NOT NULL DEFAULT '',
    homeroom_teacher_1_pos VARCHAR(255) NOT NULL DEFAULT 'ครู',
    homeroom_teacher_2_name VARCHAR(255) NOT NULL DEFAULT '',
    homeroom_teacher_2_pos VARCHAR(255) NOT NULL DEFAULT '',
    club_default_name VARCHAR(255) NOT NULL DEFAULT '( Sudoku )',
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    CONSTRAINT fk_cl_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS students (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    roll_no INT NOT NULL,
    student_code VARCHAR(64) NOT NULL DEFAULT '',
    national_id VARCHAR(32) NOT NULL DEFAULT '',
    gender VARCHAR(8) NOT NULL DEFAULT 'ช',
    prefix VARCHAR(64) NOT NULL DEFAULT 'เด็กชาย',
    first_name VARCHAR(128) NOT NULL DEFAULT '',
    last_name VARCHAR(128) NOT NULL DEFAULT '',
    birth_date VARCHAR(32) NOT NULL DEFAULT '',
    house_no VARCHAR(64) NOT NULL DEFAULT '',
    moo VARCHAR(32) NOT NULL DEFAULT '',
    road VARCHAR(128) NOT NULL DEFAULT '-',
    subdistrict VARCHAR(128) NOT NULL DEFAULT '',
    district VARCHAR(128) NOT NULL DEFAULT '',
    province VARCHAR(128) NOT NULL DEFAULT '',
    postal_code VARCHAR(16) NOT NULL DEFAULT '',
    father_prefix VARCHAR(64) NOT NULL DEFAULT 'นาย',
    father_first_name VARCHAR(128) NOT NULL DEFAULT '',
    father_last_name VARCHAR(128) NOT NULL DEFAULT '',
    mother_prefix VARCHAR(64) NOT NULL DEFAULT 'นาง',
    mother_first_name VARCHAR(128) NOT NULL DEFAULT '',
    mother_last_name VARCHAR(128) NOT NULL DEFAULT '',
    guardian_prefix VARCHAR(64) NOT NULL DEFAULT '',
    guardian_first_name VARCHAR(128) NOT NULL DEFAULT '',
    guardian_last_name VARCHAR(128) NOT NULL DEFAULT '',
    guardian_relation VARCHAR(64) NOT NULL DEFAULT 'มารดา',
    guardian_phone VARCHAR(64) NOT NULL DEFAULT '',
    enrollment_status VARCHAR(32) NOT NULL DEFAULT 'normal',
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    CONSTRAINT fk_st_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_st_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS subjects (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    sort_order INT NOT NULL,
    subject_code VARCHAR(64) NOT NULL,
    subject_name VARCHAR(255) NOT NULL,
    learning_area VARCHAR(255) NOT NULL,
    hours_per_year INT NOT NULL DEFAULT 80,
    subject_type VARCHAR(32) NOT NULL DEFAULT 'พื้นฐาน',
    credits DOUBLE NOT NULL DEFAULT 2,
    ratio_formative INT NOT NULL DEFAULT 70,
    ratio_final INT NOT NULL DEFAULT 30,
    teacher_name VARCHAR(255) NOT NULL DEFAULT '',
    term1_units LONGTEXT NOT NULL,
    term2_units LONGTEXT NOT NULL,
    CONSTRAINT fk_subj_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_subj_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS attendance_months (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    month_code VARCHAR(16) NOT NULL,
    term INT NOT NULL,
    year_be VARCHAR(16) NOT NULL,
    open_days LONGTEXT NOT NULL,
    UNIQUE KEY uq_att_month (classroom_id, month_code),
    CONSTRAINT fk_am_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_am_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS attendance_records (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    month_code VARCHAR(16) NOT NULL,
    day_num INT NOT NULL,
    status VARCHAR(8) NOT NULL DEFAULT '/',
    UNIQUE KEY uq_att_rec (classroom_id, student_id, month_code, day_num),
    CONSTRAINT fk_ar_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_ar_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_ar_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS subject_scores (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    subject_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    term1_unit_scores LONGTEXT NOT NULL,
    term1_final_score DOUBLE NULL,
    term2_unit_scores LONGTEXT NOT NULL,
    term2_final_score DOUBLE NULL,
    remedial_grade VARCHAR(16) DEFAULT '',
    special_status VARCHAR(16) DEFAULT '',
    UNIQUE KEY uq_subj_score (subject_id, student_id),
    CONSTRAINT fk_sc_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_sc_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_sc_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT fk_sc_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS reading_assessments (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    q1 INT NULL,
    q2 INT NULL,
    q3 INT NULL,
    q4 INT NULL,
    q5 INT NULL,
    note TEXT NOT NULL,
    UNIQUE KEY uq_read (classroom_id, student_id),
    CONSTRAINT fk_ra_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_ra_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_ra_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS characteristic_assessments (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    scores LONGTEXT NOT NULL,
    UNIQUE KEY uq_char (classroom_id, student_id),
    CONSTRAINT fk_ca_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_ca_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_ca_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS activity_assessments (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    classroom_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    guidance VARCHAR(32) NOT NULL DEFAULT 'ผ่าน',
    scout VARCHAR(32) NOT NULL DEFAULT 'ผ่าน',
    club VARCHAR(32) NOT NULL DEFAULT 'ผ่าน',
    club_name VARCHAR(255) NOT NULL DEFAULT '',
    social_service VARCHAR(32) NOT NULL DEFAULT 'ผ่าน',
    UNIQUE KEY uq_act (classroom_id, student_id),
    CONSTRAINT fk_aa_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_aa_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_aa_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS school_files (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL,
    category VARCHAR(32) NOT NULL,
    filename VARCHAR(255) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) NOT NULL DEFAULT '',
    size_bytes INT NOT NULL DEFAULT 0,
    uploaded_by VARCHAR(255) NOT NULL DEFAULT '',
    description TEXT NOT NULL,
    file_data LONGBLOB NULL,
    created_at VARCHAR(64) NOT NULL,
    CONSTRAINT fk_sf_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensureMysqlSchema(): Promise<Pool> {
  const cfg = resolveMysqlConfig();
  const pool = await getRawMysqlPool();

  if (globalForMysql.__pp56MysqlInitPromise && globalForMysql.__pp56MysqlInitKey === cfg.uriKey) {
    await globalForMysql.__pp56MysqlInitPromise;
    return pool;
  }

  const initPromise = (async () => {
    for (const stmt of SCHEMA_STATEMENTS) {
      await pool.query(stmt);
    }

    // Default Super Admin
    const [saRows] = await pool.query<RowDataPacket[]>(
      `SELECT id FROM users WHERE role = 'super_admin' LIMIT 1`
    );
    if (saRows.length === 0) {
      const now = new Date().toISOString();
      const hash = bcrypt.hashSync('admin1234', 10);
      await pool.query(
        `INSERT IGNORE INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
         VALUES ('00000000-0000-4000-8000-000000000001', NULL, 'superadmin', 'ผู้ดูแลระบบกลาง (Super Admin)', 'superadmin@pp56.local', 'super_admin', 'ผู้ดูแลระบบส่วนกลาง', '[]', ?, 1, ?, ?)`,
        [hash, now, now]
      );
    }

    // Default site settings row
    await pool.query(
      `INSERT IGNORE INTO site_settings (id, site_name, site_subtitle, logo_filename, logo_mime, logo_data, updated_at)
       VALUES (1, 'PP56 CORE', 'ระบบบริหารจัดการ ปพ.5 – ปพ.6 ออนไลน์', '', '', NULL, ?)`,
      [new Date().toISOString()]
    );
  })();

  globalForMysql.__pp56MysqlInitPromise = initPromise;
  globalForMysql.__pp56MysqlInitKey = cfg.uriKey;

  try {
    await initPromise;
  } catch (err) {
    globalForMysql.__pp56MysqlInitPromise = undefined;
    globalForMysql.__pp56MysqlInitKey = undefined;
    throw err;
  }

  return pool;
}

export async function queryRows<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = await ensureMysqlSchema();
  const [rows] = await pool.query<RowDataPacket[]>(sql, params);
  return rows as unknown as T[];
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | undefined> {
  const rows = await queryRows<T>(sql, params);
  return rows[0];
}

export async function execSql(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const pool = await ensureMysqlSchema();
  const [res] = await pool.query<ResultSetHeader>(sql, params);
  return res;
}

export async function withMysqlTx<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const pool = await ensureMysqlSchema();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
