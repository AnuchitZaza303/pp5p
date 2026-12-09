import ExcelJS from 'exceljs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { buildClassroomReports } from './reports-service';
import {
  CHARACTERISTIC_GROUPS,
  LEARNING_AREAS,
  THAI_MONTHS,
} from './pp56-calc';
import {
  ensureSchoolFolders,
  resolveSafeSchoolFile,
} from './storage';
import { defaultUnits } from './db/school';

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result);
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('');
    }
    if ('text' in val && val.text !== undefined) {
      return String(val.text);
    }
    if (val instanceof Date) {
      const d = String(val.getUTCDate()).padStart(2, '0');
      const m = String(val.getUTCMonth() + 1).padStart(2, '0');
      const y = val.getUTCFullYear() + 543;
      return `${d}/${m}/${y}`;
    }
  }
  return String(val).trim();
}

function cellToNumber(val: ExcelJS.CellValue): number | null {
  const s = cellToString(val);
  if (!s) return null;
  const n = Number(s);
  return Number.isNaN(n) ? null : n;
}

export async function exportClassroomToExcel(params: {
  db: DatabaseSync;
  folderName: string;
  classroomId: string;
  actorName: string;
}): Promise<{ fileId: string; filename: string; originalName: string; sizeBytes: number; filePath: string }> {
  const data = buildClassroomReports(params.db, params.classroomId);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ระบบ ปพ.5-6 ออนไลน์';
  wb.created = new Date();

  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2E8F0' },
  };
  const boldFont: Partial<ExcelJS.Font> = { bold: true, size: 11 };

  // 1. ข้อมูลพื้นฐาน
  const wsInfo = wb.addWorksheet('ข้อมูลพื้นฐาน');
  wsInfo.addRow(['ข้อมูลพื้นฐานสถานศึกษา และข้อมูลประจำชั้น']);
  wsInfo.getRow(1).font = { bold: true, size: 14 };
  wsInfo.addRow(['โรงเรียน', data.schoolProfile?.school_name || '']);
  wsInfo.addRow(['รหัสโรงเรียน', data.schoolProfile?.school_code || '']);
  wsInfo.addRow(['สังกัด', data.schoolProfile?.affiliation || '']);
  wsInfo.addRow(['ตำบล', data.schoolProfile?.subdistrict || '', 'อำเภอ', data.schoolProfile?.district || '', 'จังหวัด', data.schoolProfile?.province || '']);
  wsInfo.addRow(['ปีการศึกษา', data.classroom.academic_year, 'ระดับชั้น', data.classroom.grade_level, 'ห้อง', data.classroom.room_name]);
  wsInfo.addRow(['วันเปิดเรียน', data.classroom.school_open_date, 'วันที่อนุมัติ', `${data.classroom.approval_day} ${data.classroom.approval_month} ${data.classroom.approval_year}`]);
  wsInfo.addRow(['หัวหน้าฝ่ายวิชาการ', data.classroom.head_academic_name, 'ตำแหน่ง', data.classroom.head_academic_position]);
  wsInfo.addRow(['ผู้อำนวยการ', data.classroom.director_name, 'ตำแหน่ง', data.classroom.director_position]);
  wsInfo.addRow(['ครูประจำชั้น 1', data.classroom.homeroom_teacher_1_name, 'ตำแหน่ง', data.classroom.homeroom_teacher_1_pos]);
  wsInfo.columns = [{ width: 22 }, { width: 32 }, { width: 14 }, { width: 28 }, { width: 14 }, { width: 24 }];

  // 2. ข้อมูลนร.1
  const wsStd = wb.addWorksheet('ข้อมูลนร.1');
  wsStd.addRow([
    'เลขที่', 'รหัสนักเรียน', 'เลขประจำตัวประชาชน', 'เพศ', 'คำนำหน้าชื่อ', 'ชื่อ', 'นามสกุล', 'วันเกิด',
    'อายุ(ปี/เดือน)', 'เลขที่บ้าน', 'หมู่', 'ถนน', 'ตำบล', 'อำเภอ', 'จังหวัด', 'รหัสไปรษณีย์',
    'ชื่อบิดา', 'ชื่อมารดา', 'ชื่อผู้ปกครอง', 'ความเกี่ยวข้อง', 'หมายเลขโทรศัพท์',
  ]);
  wsStd.getRow(1).eachCell((c) => { c.fill = headerFill; c.font = boldFont; });
  for (const sr of data.studentReports) {
    const s = sr.student;
    wsStd.addRow([
      s.roll_no, s.student_code, s.national_id, s.gender, s.prefix, s.first_name, s.last_name, s.birth_date,
      sr.age.label, s.house_no, s.moo, s.road, s.subdistrict, s.district, s.province, s.postal_code,
      `${s.father_prefix}${s.father_first_name} ${s.father_last_name}`.trim(),
      `${s.mother_prefix}${s.mother_first_name} ${s.mother_last_name}`.trim(),
      `${s.guardian_prefix}${s.guardian_first_name} ${s.guardian_last_name}`.trim(),
      s.guardian_relation, s.guardian_phone,
    ]);
  }
  wsStd.columns.forEach((col) => { col.width = 16; });

  // 3. กำหนดรายวิชา
  const wsSubj = wb.addWorksheet('กำหนดรายวิชา');
  wsSubj.addRow(['ที่', 'รหัสวิชา', 'ชื่อวิชา', 'กลุ่มสาระการเรียนรู้', 'ชั่วโมง/ปี', 'ประเภทวิชา', 'หน่วยกิต', 'สัดส่วนระหว่างเรียน', 'สัดส่วนปลายภาค', 'ครูผู้สอน']);
  wsSubj.getRow(1).eachCell((c) => { c.fill = headerFill; c.font = boldFont; });
  data.subjects.forEach((subj, i) => {
    wsSubj.addRow([
      i + 1, subj.subject_code, subj.subject_name, subj.learning_area,
      subj.hours_per_year, subj.subject_type, subj.credits,
      subj.ratio_formative, subj.ratio_final, subj.teacher_name || '',
    ]);
  });
  wsSubj.columns.forEach((col) => { col.width = 20; });

  // 4. สรุปเวลาเรียน
  const wsAtt = wb.addWorksheet('สรุปเวลาเรียน');
  wsAtt.addRow([
    'เลขที่', 'ชื่อ - สกุล',
    ...THAI_MONTHS.map((m) => m.name),
    'รวมภาคเรียนที่ 1', 'รวมภาคเรียนที่ 2', 'รวมมาเรียน', 'ป่วย', 'ลา', 'ขาด', 'ร้อยละ', 'ผลการประเมิน',
  ]);
  wsAtt.getRow(1).eachCell((c) => { c.fill = headerFill; c.font = boldFont; });
  for (const sr of data.studentReports) {
    wsAtt.addRow([
      sr.student.roll_no,
      sr.fullName,
      ...THAI_MONTHS.map((m) => sr.attendance.byMonth[m.code]?.present ?? 0),
      sr.attendance.term1Present,
      sr.attendance.term2Present,
      sr.attendance.totalPresent,
      sr.attendance.totalSick,
      sr.attendance.totalLeave,
      sr.attendance.totalAbsent,
      sr.attendance.percent ?? '-',
      sr.attendance.passed === null ? '-' : sr.attendance.passed ? 'ผ่าน' : 'ไม่ผ่าน',
    ]);
  }

  // 5. ปพ.5 สรุปผลการเรียน
  const wsPp5 = wb.addWorksheet('ปพ.5');
  wsPp5.addRow([`สมุดบันทึกการพัฒนาคุณภาพผู้เรียน (ปพ.5) - ${data.schoolProfile?.school_name || ''}`]);
  wsPp5.addRow([`ชั้น ${data.classroom.grade_level} ห้อง ${data.classroom.room_name} ปีการศึกษา ${data.classroom.academic_year}`]);
  wsPp5.addRow(['รหัสวิชา', 'รายวิชา', '4', '3.5', '3', '2.5', '2', '1.5', '1', '0', 'คะแนนเฉลี่ย']);
  wsPp5.getRow(3).eachCell((c) => { c.fill = headerFill; c.font = boldFont; });
  for (const d of data.subjectDistributions) {
    wsPp5.addRow([
      d.subject_code, d.subject_name,
      d.counts['4'], d.counts['3.5'], d.counts['3'], d.counts['2.5'],
      d.counts['2'], d.counts['1.5'], d.counts['1'], d.counts['0'],
      d.avgScore,
    ]);
  }
  wsPp5.addRow([]);
  wsPp5.addRow(['สรุปผลการประเมินอื่น ๆ', 'ดีเยี่ยม (3)', 'ดี (2)', 'ผ่าน (1)', 'ไม่ผ่าน (0)']);
  wsPp5.addRow(['คุณลักษณะอันพึงประสงค์', data.charCounts['3'], data.charCounts['2'], data.charCounts['1'], data.charCounts['0']]);
  wsPp5.addRow(['การอ่าน คิดวิเคราะห์ และเขียน', data.readCounts['3'], data.readCounts['2'], data.readCounts['1'], data.readCounts['0']]);
  wsPp5.addRow(['กิจกรรมพัฒนาผู้เรียน', 'ผ่าน', data.actCounts.pass, 'ไม่ผ่าน', data.actCounts.fail]);

  // 6. Pสรุปเกรด & ปพ.6 สรุปรายบุคคล
  const wsGrades = wb.addWorksheet('Pสรุปเกรด');
  wsGrades.addRow([
    'เลขที่', 'รหัสนักเรียน', 'ชื่อ - สกุล',
    ...data.subjects.map((s) => `${s.subject_code} ${s.subject_name}`),
    'เกรดเฉลี่ย (GPA)', 'คุณลักษณะฯ', 'การอ่านฯ', 'กิจกรรมพัฒนาผู้เรียน',
  ]);
  wsGrades.getRow(1).eachCell((c) => { c.fill = headerFill; c.font = boldFont; });
  for (const sr of data.studentReports) {
    wsGrades.addRow([
      sr.student.roll_no,
      sr.student.student_code,
      sr.fullName,
      ...sr.subjectResults.map((r) => r.finalDisplayGrade || '-'),
      sr.gpaAnnual ?? '-',
      sr.characteristics.levelLabel || '-',
      sr.reading.levelLabel || '-',
      sr.activities.overall,
    ]);
  }

  // 7. Per-subject score sheets
  const usedSheetNames = new Set(wb.worksheets.map((w) => w.name));
  for (const subj of data.subjects) {
    const rawTitle = `${subj.subject_code} ${subj.subject_name}`.replace(/[\\/*?:[\]]/g, '').trim();
    let candidate = rawTitle.slice(0, 31) || subj.subject_code || 'วิชา';
    let suffix = 2;
    while (usedSheetNames.has(candidate)) {
      const sfx = ` (${suffix++})`;
      candidate = rawTitle.slice(0, 31 - sfx.length) + sfx;
    }
    usedSheetNames.add(candidate);
    const ws = wb.addWorksheet(candidate);
    ws.addRow([`แบบบันทึกคะแนนรายวิชา ${subj.subject_code} ${subj.subject_name} (${subj.hours_per_year} ชม./ปี)`]);
    ws.addRow([
      'เลขที่', 'รหัสประจำตัว', 'ชื่อ - สกุล',
      `ภ.1 ระหว่างเรียน (${subj.ratio_formative})`, `ภ.1 ปลายภาค (${subj.ratio_final})`, 'ภ.1 รวม', 'ภ.1 เกรด',
      `ภ.2 ระหว่างเรียน (${subj.ratio_formative})`, `ภ.2 ปลายภาค (${subj.ratio_final})`, 'ภ.2 รวม', 'ภ.2 เกรด',
      'เฉลี่ยรายปี', 'ระดับผลการเรียน',
    ]);
    ws.getRow(2).eachCell((c) => { c.fill = headerFill; c.font = boldFont; });
    for (const sr of data.studentReports) {
      const r = sr.subjectResults.find((x) => x.subjectId === subj.id)!;
      ws.addRow([
        sr.student.roll_no,
        sr.student.student_code,
        sr.fullName,
        r.term1FormativeScaled ?? '',
        r.term1Final ?? '',
        r.term1Total ?? '',
        r.term1Grade ?? '',
        r.term2FormativeScaled ?? '',
        r.term2Final ?? '',
        r.term2Total ?? '',
        r.term2Grade ?? '',
        r.annualTotal ?? '',
        r.finalDisplayGrade || '',
      ]);
    }
  }

  // 8. การอ่าน, คุณลักษณะ, พัฒนาผู้เรียน
  const wsRead = wb.addWorksheet('การอ่าน');
  wsRead.addRow(['เลขที่', 'ชื่อ - สกุล', 'ข้อ 1', 'ข้อ 2', 'ข้อ 3', 'ข้อ 4', 'ข้อ 5', 'ระดับ', 'ผลการประเมิน']);
  for (const sr of data.studentReports) {
    wsRead.addRow([
      sr.student.roll_no, sr.fullName,
      sr.reading.q1 ?? '', sr.reading.q2 ?? '', sr.reading.q3 ?? '', sr.reading.q4 ?? '', sr.reading.q5 ?? '',
      sr.reading.levelCode, sr.reading.levelLabel,
    ]);
  }

  const wsChar = wb.addWorksheet('คุณลักษณะ');
  const charKeys = CHARACTERISTIC_GROUPS.flatMap((g) => g.indicators.map((i) => i.key));
  wsChar.addRow(['เลขที่', 'ชื่อ - สกุล', ...charKeys, 'ระดับ', 'ผลการประเมิน']);
  for (const sr of data.studentReports) {
    wsChar.addRow([
      sr.student.roll_no, sr.fullName,
      ...charKeys.map((k) => sr.characteristics.scores[k] ?? ''),
      sr.characteristics.levelCode, sr.characteristics.levelLabel,
    ]);
  }

  const wsAct = wb.addWorksheet('พัฒนาผู้เรียน');
  wsAct.addRow(['เลขที่', 'ชื่อ - สกุล', 'แนะแนว', 'ลูกเสือ/เนตรนารี', 'ชุมนุม', 'ชื่อชุมนุม', 'เพื่อสังคมฯ', 'ผลการประเมิน']);
  for (const sr of data.studentReports) {
    wsAct.addRow([
      sr.student.roll_no, sr.fullName,
      sr.activities.guidance, sr.activities.scout, sr.activities.club,
      sr.activities.club_name, sr.activities.social_service, sr.activities.overall,
    ]);
  }

  // Save directly to school's isolated exports folder!
  ensureSchoolFolders(params.folderName);
  const originalName = `ปพ.5-6_${data.classroom.grade_level}_ปี${data.classroom.academic_year}.xlsx`;
  const storedFilename = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}.xlsx`;
  const filePath = resolveSafeSchoolFile(params.folderName, 'exports', storedFilename);

  const arrayBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer);
  fs.writeFileSync(filePath, buffer);

  const fileId = crypto.randomUUID();
  params.db
    .prepare(
      `INSERT INTO school_files (id, category, filename, original_name, mime_type, size_bytes, uploaded_by, description, created_at)
       VALUES (?, 'exports', ?, ?, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ?, ?, ?, ?)`
    )
    .run(
      fileId,
      storedFilename,
      originalName,
      buffer.length,
      params.actorName,
      `ส่งออกไฟล์ ปพ.5-6 (${data.classroom.grade_level} ปีการศึกษา ${data.classroom.academic_year})`,
      new Date().toISOString()
    );

  return { fileId, filename: storedFilename, originalName, sizeBytes: buffer.length, filePath };
}

export async function importExcelIntoClassroom(params: {
  db: DatabaseSync;
  classroomId: string;
  buffer: Buffer;
}): Promise<{ importedStudents: number; importedSubjects: number }> {
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await wb.xlsx.load(params.buffer as any);

  let importedStudents = 0;
  let importedSubjects = 0;
  const now = new Date().toISOString();

  // Check ข้อมูลพื้นฐาน
  const wsInfo = wb.getWorksheet('ข้อมูลพื้นฐาน');
  if (wsInfo) {
    const academicYear = cellToString(wsInfo.getCell('T5').value);
    const gradeLevel = cellToString(wsInfo.getCell('T6').value);
    const headName = cellToString(wsInfo.getCell('E8').value);
    const directorName = cellToString(wsInfo.getCell('E10').value);
    const teacherName = cellToString(wsInfo.getCell('T8').value);
    if (academicYear || gradeLevel) {
      params.db
        .prepare(
          `UPDATE classrooms SET
            academic_year = COALESCE(NULLIF(?, ''), academic_year),
            grade_level = COALESCE(NULLIF(?, ''), grade_level),
            head_academic_name = COALESCE(NULLIF(?, ''), head_academic_name),
            director_name = COALESCE(NULLIF(?, ''), director_name),
            homeroom_teacher_1_name = COALESCE(NULLIF(?, ''), homeroom_teacher_1_name),
            updated_at = ?
          WHERE id = ?`
        )
        .run(academicYear, gradeLevel, headName, directorName, teacherName, now, params.classroomId);
    }
  }

  // Check ข้อมูลนร.1
  const wsStd1 = wb.getWorksheet('ข้อมูลนร.1');
  if (wsStd1) {
    params.db.exec('BEGIN');
    try {
      let rollCounter = 1;
      for (let r = 6; r <= wsStd1.rowCount; r++) {
        const row = wsStd1.getRow(r);
        const firstName = cellToString(row.getCell(7).value); // Col G
        const studentCode = cellToString(row.getCell(4).value); // Col D
        if (!firstName && !studentCode) continue;

        const existing = studentCode
          ? (params.db
              .prepare(`SELECT id FROM students WHERE classroom_id = ? AND student_code = ?`)
              .get(params.classroomId, studentCode) as { id: string } | undefined)
          : undefined;

        const nationalId = cellToString(row.getCell(3).value);
        const gender = cellToString(row.getCell(5).value) === 'ญ' ? 'ญ' : 'ช';
        const prefix = cellToString(row.getCell(6).value) || (gender === 'ญ' ? 'เด็กหญิง' : 'เด็กชาย');
        const lastName = cellToString(row.getCell(8).value);
        const birthDate = cellToString(row.getCell(9).value);
        const houseNo = cellToString(row.getCell(12).value);
        const moo = cellToString(row.getCell(13).value);
        const road = cellToString(row.getCell(14).value) || '-';
        const subdistrict = cellToString(row.getCell(15).value);
        const district = cellToString(row.getCell(16).value);
        const province = cellToString(row.getCell(17).value);
        const postalCode = cellToString(row.getCell(18).value);

        const fPrefix = cellToString(row.getCell(19).value);
        const fFirst = cellToString(row.getCell(20).value);
        const fLast = cellToString(row.getCell(21).value);
        const mPrefix = cellToString(row.getCell(22).value);
        const mFirst = cellToString(row.getCell(23).value);
        const mLast = cellToString(row.getCell(24).value);
        const gPrefix = cellToString(row.getCell(25).value);
        const gFirst = cellToString(row.getCell(26).value);
        const gLast = cellToString(row.getCell(27).value);
        const gRel = cellToString(row.getCell(28).value);
        const gPhone = cellToString(row.getCell(29).value);

        if (!existing) {
          params.db
            .prepare(
              `INSERT INTO students (
                id, classroom_id, roll_no, student_code, national_id, gender, prefix, first_name, last_name, birth_date,
                house_no, moo, road, subdistrict, district, province, postal_code,
                father_prefix, father_first_name, father_last_name,
                mother_prefix, mother_first_name, mother_last_name,
                guardian_prefix, guardian_first_name, guardian_last_name, guardian_relation, guardian_phone,
                enrollment_status, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'normal', ?, ?)`
            )
            .run(
              crypto.randomUUID(),
              params.classroomId,
              rollCounter++,
              studentCode,
              nationalId,
              gender,
              prefix,
              firstName,
              lastName,
              birthDate,
              houseNo,
              moo,
              road,
              subdistrict,
              district,
              province,
              postalCode,
              fPrefix,
              fFirst,
              fLast,
              mPrefix,
              mFirst,
              mLast,
              gPrefix,
              gFirst,
              gLast,
              gRel,
              gPhone,
              now,
              now
            );
          importedStudents++;
        }
      }
      params.db.exec('COMMIT');
    } catch (err) {
      params.db.exec('ROLLBACK');
      throw err;
    }
  }

  // Check กำหนดรายวิชา (original workbook uses rows 7..20 cols D..M)
  const wsSubj = wb.getWorksheet('กำหนดรายวิชา');
  if (wsSubj) {
    const startRow = wsSubj.getCell('E7').value ? 7 : 2;
    for (let r = startRow; r <= startRow + 20; r++) {
      const row = wsSubj.getRow(r);
      const code = cellToString(row.getCell(5).value); // Col E
      const name = cellToString(row.getCell(6).value); // Col F
      if (!code || !name) continue;
      const exists = params.db
        .prepare(`SELECT id FROM subjects WHERE classroom_id = ? AND subject_code = ?`)
        .get(params.classroomId, code);
      if (!exists) {
        const area = cellToString(row.getCell(7).value) || LEARNING_AREAS[0];
        const hours = cellToNumber(row.getCell(8).value) ?? 40;
        const type = cellToString(row.getCell(9).value) === 'เพิ่มเติม' ? 'เพิ่มเติม' : 'พื้นฐาน';
        const rForm = cellToNumber(row.getCell(11).value) ?? 70;
        const rFinal = cellToNumber(row.getCell(12).value) ?? 30;
        const teacher = cellToString(row.getCell(13).value);
        params.db
          .prepare(
            `INSERT INTO subjects (id, classroom_id, sort_order, subject_code, subject_name, learning_area, hours_per_year, subject_type, credits, ratio_formative, ratio_final, teacher_name, term1_units, term2_units)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            crypto.randomUUID(),
            params.classroomId,
            r,
            code,
            name,
            area,
            hours,
            type,
            hours / 40,
            rForm,
            rFinal,
            teacher,
            JSON.stringify(defaultUnits('t1', 5)),
            JSON.stringify(defaultUnits('t2', 5))
          );
        importedSubjects++;
      }
    }
  }

  return { importedStudents, importedSubjects };
}
