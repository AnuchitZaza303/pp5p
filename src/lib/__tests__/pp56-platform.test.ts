import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Point APP_STORAGE_DIR to an isolated temporary folder for tests
const tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'pp56-test-'));
process.env.APP_STORAGE_DIR = tmpStorage;

import {
  computeActivitySummary,
  computeAgeYearsMonths,
  computeCharacteristicAssessment,
  computeReadingAssessment,
  computeSubjectResult,
  scoreToGrade,
} from '../pp56-calc';
import {
  deleteSchoolAndFolder,
  getSystemDb,
  registerSchoolWithAdmin,
} from '../db/system';
import { closeAllSchoolDbs, getSchoolDb } from '../db/school';
import {
  getSchoolDir,
  getSchoolFolderStats,
  resolveSafeSchoolFile,
} from '../storage';
import { exportClassroomToExcel, importExcelIntoClassroom } from '../excel-service';

test.after(() => {
  closeAllSchoolDbs();
  try {
    getSystemDb().close();
  } catch {
    // ignore
  }
  fs.rmSync(tmpStorage, { recursive: true, force: true });
});

test('PP5-6 calculation engine matches Excel grading & assessment rules', () => {
  assert.equal(scoreToGrade(80), 4);
  assert.equal(scoreToGrade(79.5), 4);
  assert.equal(scoreToGrade(75), 3.5);
  assert.equal(scoreToGrade(70), 3);
  assert.equal(scoreToGrade(65), 2.5);
  assert.equal(scoreToGrade(60), 2);
  assert.equal(scoreToGrade(55), 1.5);
  assert.equal(scoreToGrade(50), 1);
  assert.equal(scoreToGrade(49), 0);

  const res = computeSubjectResult(
    {
      id: 'sub1',
      sort_order: 1,
      subject_code: 'ท16101',
      subject_name: 'ภาษาไทย',
      learning_area: 'ภาษาไทย',
      hours_per_year: 160,
      subject_type: 'พื้นฐาน',
      credits: 4,
      ratio_formative: 70,
      ratio_final: 30,
      term1_units: [
        { key: 'u1', label: '1', maxScore: 50 },
        { key: 'u2', label: '2', maxScore: 50 },
      ],
      term2_units: [
        { key: 'u1', label: '1', maxScore: 50 },
        { key: 'u2', label: '2', maxScore: 50 },
      ],
    },
    {
      term1_unit_scores: { u1: 40, u2: 40 }, // 80/100 -> scaled 56/70
      term1_final_score: 24, // 56+24 = 80 -> grade 4
      term2_unit_scores: { u1: 35, u2: 35 }, // 70/100 -> scaled 49/70
      term2_final_score: 21, // 49+21 = 70 -> grade 3
    }
  );
  assert.equal(res.term1FormativeScaled, 56);
  assert.equal(res.term1Total, 80);
  assert.equal(res.term1Grade, 4);
  assert.equal(res.term2Total, 70);
  assert.equal(res.term2Grade, 3);
  assert.equal(res.annualTotal, 75);
  assert.equal(res.annualGrade, 3.5);

  const readRes = computeReadingAssessment({ q1: 3, q2: 3, q3: 2, q4: 2, q5: 3 });
  assert.equal(readRes.levelCode, '3');
  assert.equal(readRes.levelLabel, 'ดีเยี่ยม');

  const charScores: Record<string, number> = {};
  ['1.1','1.2','1.3','1.4','2.1','2.2','3.1','4.1','4.2','5.1','5.2','6.1','6.2','7.1','7.2','7.3','8.1','8.2'].forEach(
    (k) => { charScores[k] = 2; }
  );
  const charRes = computeCharacteristicAssessment(charScores);
  assert.equal(charRes.levelCode, '2');
  assert.equal(charRes.levelLabel, 'ดี');

  assert.equal(computeActivitySummary({ guidance: 'ผ่าน', scout: 'ผ่าน', club: 'ผ่าน', social_service: 'ผ่าน' }), 'ผ่าน');
  assert.equal(computeActivitySummary({ guidance: 'ผ่าน', scout: 'ไม่ผ่าน', club: 'ผ่าน', social_service: 'ผ่าน' }), 'ไม่ผ่าน');

  const age = computeAgeYearsMonths('30/07/2557', '2026-05-16');
  assert.equal(age.years, 11);
  assert.equal(age.months, 9);
});

test('Multi-school registration, folder isolation, and automatic folder deletion', () => {
  const { school: schA, adminUser: admA } = registerSchoolWithAdmin({
    school_code: '1014310001',
    name: 'โรงเรียนทดสอบ ก',
    admin_username: 'admin_a',
    admin_password: 'secret',
    admin_full_name: 'แอดมิน ก',
  });
  const { school: schB } = registerSchoolWithAdmin({
    school_code: '1014310002',
    name: 'โรงเรียนทดสอบ ข',
    admin_username: 'admin_b',
    admin_password: 'secret',
    admin_full_name: 'แอดมิน ข',
  });

  assert.equal(admA.school_id, schA.id);
  assert.notEqual(schA.folder_name, schB.folder_name);

  const dirA = getSchoolDir(schA.folder_name);
  const dirB = getSchoolDir(schB.folder_name);
  assert.ok(fs.existsSync(dirA));
  assert.ok(fs.existsSync(path.join(dirA, 'uploads')));
  assert.ok(fs.existsSync(path.join(dirA, 'exports')));
  assert.ok(fs.existsSync(path.join(dirA, 'documents')));
  assert.ok(fs.existsSync(path.join(dirA, 'school.db')));
  assert.ok(fs.existsSync(dirB));

  // Path traversal protection
  assert.throws(() => resolveSafeSchoolFile(schA.folder_name, 'uploads', '../secret.txt'));
  assert.throws(() => resolveSafeSchoolFile(schA.folder_name, 'uploads', '../../system.db'));

  // Delete School A -> automatically removes School A's folder, leaves School B intact
  deleteSchoolAndFolder(schA.id);
  assert.equal(fs.existsSync(dirA), false);
  assert.equal(getSchoolFolderStats(schA.folder_name).exists, false);
  assert.equal(fs.existsSync(dirB), true);
  assert.equal(getSchoolFolderStats(schB.folder_name).exists, true);
});

test('Excel import from reference ปพ.5-6 (ป.6).xlsx and export into isolated school folder', async () => {
  const refPath = '/Users/anuchit/Desktop/MyProjects/รวมงาน/Data/งานเทอม 1 ปีการศึกษา 2568/ปพ.เปล่า/ป.6/ปพ.5-6 (ป.6).xlsx';
  if (!fs.existsSync(refPath)) return;

  const { school } = registerSchoolWithAdmin({
    school_code: '1014319999',
    name: 'โรงเรียนทดสอบนำเข้า',
    admin_username: 'admin_imp',
    admin_password: 'secret',
    admin_full_name: 'ครูทดสอบ',
  });

  const db = getSchoolDb(school.folder_name);
  const classroom = db.prepare(`SELECT id FROM classrooms LIMIT 1`).get() as { id: string };
  const buf = fs.readFileSync(refPath);

  const imported = await importExcelIntoClassroom({ db, classroomId: classroom.id, buffer: buf });
  assert.ok(imported.importedStudents >= 3, 'Should import all 3 sample students from reference workbook');

  const exported = await exportClassroomToExcel({
    db,
    folderName: school.folder_name,
    classroomId: classroom.id,
    actorName: 'ครูทดสอบ',
  });
  assert.ok(fs.existsSync(exported.filePath));
  assert.ok(exported.filePath.startsWith(path.join(getSchoolDir(school.folder_name), 'exports')));
  assert.ok(exported.sizeBytes > 5000);
});
