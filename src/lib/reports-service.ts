import { DatabaseSync } from 'node:sqlite';
import {
  computeActivitySummary,
  computeAgeYearsMonths,
  computeCharacteristicAssessment,
  computeReadingAssessment,
  computeSubjectResult,
  GRADE_TIERS,
  SubjectConfig,
  SubjectScoreInput,
  THAI_MONTHS,
} from './pp56-calc';

export interface ClassroomRow {
  id: string;
  academic_year: string;
  grade_level: string;
  room_name: string;
  school_open_date: string;
  approval_day: string;
  approval_month: string;
  approval_year: string;
  head_academic_name: string;
  head_academic_position: string;
  deputy_director_name: string;
  deputy_director_position: string;
  director_name: string;
  director_position: string;
  director_acting_note: string;
  homeroom_teacher_1_name: string;
  homeroom_teacher_1_pos: string;
  homeroom_teacher_2_name: string;
  homeroom_teacher_2_pos: string;
  club_default_name: string;
}

export interface StudentRow {
  id: string;
  classroom_id: string;
  roll_no: number;
  student_code: string;
  national_id: string;
  gender: 'ช' | 'ญ';
  prefix: string;
  first_name: string;
  last_name: string;
  birth_date: string;
  house_no: string;
  moo: string;
  road: string;
  subdistrict: string;
  district: string;
  province: string;
  postal_code: string;
  father_prefix: string;
  father_first_name: string;
  father_last_name: string;
  mother_prefix: string;
  mother_first_name: string;
  mother_last_name: string;
  guardian_prefix: string;
  guardian_first_name: string;
  guardian_last_name: string;
  guardian_relation: string;
  guardian_phone: string;
  enrollment_status: 'normal' | 'transferred_in' | 'transferred_out' | 'repeat' | 'promoted';
}

export function parseSubjectRow(row: Record<string, unknown>): SubjectConfig {
  return {
    id: String(row.id),
    sort_order: Number(row.sort_order),
    subject_code: String(row.subject_code),
    subject_name: String(row.subject_name),
    learning_area: String(row.learning_area),
    hours_per_year: Number(row.hours_per_year),
    subject_type: row.subject_type === 'เพิ่มเติม' ? 'เพิ่มเติม' : 'พื้นฐาน',
    credits: Number(row.credits),
    ratio_formative: Number(row.ratio_formative),
    ratio_final: Number(row.ratio_final),
    teacher_name: String(row.teacher_name || ''),
    term1_units: JSON.parse(String(row.term1_units || '[]')),
    term2_units: JSON.parse(String(row.term2_units || '[]')),
  };
}

export function buildClassroomReports(db: DatabaseSync, classroomId: string) {
  const profile = db.prepare(`SELECT * FROM school_profile WHERE id = 1`).get() as Record<string, string> | undefined;
  const classroom = db.prepare(`SELECT * FROM classrooms WHERE id = ?`).get(classroomId) as unknown as
    | ClassroomRow
    | undefined;
  if (!classroom) {
    throw new Error('ไม่พบข้อมูลห้องเรียน');
  }

  const students = db
    .prepare(`SELECT * FROM students WHERE classroom_id = ? ORDER BY roll_no ASC, student_code ASC`)
    .all(classroomId) as unknown as StudentRow[];

  const rawSubjects = db
    .prepare(`SELECT * FROM subjects WHERE classroom_id = ? ORDER BY sort_order ASC`)
    .all(classroomId) as Record<string, unknown>[];
  const subjects = rawSubjects.map(parseSubjectRow);

  const rawScores = db
    .prepare(`SELECT * FROM subject_scores WHERE classroom_id = ?`)
    .all(classroomId) as Array<{
    subject_id: string;
    student_id: string;
    term1_unit_scores: string;
    term1_final_score: number | null;
    term2_unit_scores: string;
    term2_final_score: number | null;
    remedial_grade: string | null;
    special_status: string | null;
  }>;

  const scoreMap = new Map<string, SubjectScoreInput>();
  for (const sc of rawScores) {
    scoreMap.set(`${sc.subject_id}::${sc.student_id}`, {
      term1_unit_scores: JSON.parse(sc.term1_unit_scores || '{}'),
      term1_final_score: sc.term1_final_score,
      term2_unit_scores: JSON.parse(sc.term2_unit_scores || '{}'),
      term2_final_score: sc.term2_final_score,
      remedial_grade: sc.remedial_grade,
      special_status: sc.special_status,
    });
  }

  // Attendance summary
  const months = db
    .prepare(`SELECT * FROM attendance_months WHERE classroom_id = ?`)
    .all(classroomId) as Array<{ month_code: string; term: number; year_be: string; open_days: string }>;
  const monthOpenMap = new Map<string, number[]>();
  for (const m of months) {
    monthOpenMap.set(m.month_code, JSON.parse(m.open_days || '[]'));
  }

  const attRecords = db
    .prepare(`SELECT student_id, month_code, day_num, status FROM attendance_records WHERE classroom_id = ?`)
    .all(classroomId) as Array<{ student_id: string; month_code: string; day_num: number; status: string }>;

  const totalOpenTerm1 = THAI_MONTHS.filter((m) => m.term === 1).reduce(
    (sum, m) => sum + (monthOpenMap.get(m.code)?.length || 0),
    0
  );
  const totalOpenTerm2 = THAI_MONTHS.filter((m) => m.term === 2).reduce(
    (sum, m) => sum + (monthOpenMap.get(m.code)?.length || 0),
    0
  );
  const totalOpenYear = totalOpenTerm1 + totalOpenTerm2;

  const studentAttMap = new Map<
    string,
    {
      byMonth: Record<string, { present: number; sick: number; leave: number; absent: number }>;
      term1Present: number;
      term2Present: number;
      totalPresent: number;
      totalSick: number;
      totalLeave: number;
      totalAbsent: number;
      percent: number | null;
      passed: boolean | null;
    }
  >();

  for (const st of students) {
    const byMonth: Record<string, { present: number; sick: number; leave: number; absent: number }> = {};
    for (const m of THAI_MONTHS) {
      byMonth[m.code] = { present: 0, sick: 0, leave: 0, absent: 0 };
    }
    studentAttMap.set(st.id, {
      byMonth,
      term1Present: 0,
      term2Present: 0,
      totalPresent: 0,
      totalSick: 0,
      totalLeave: 0,
      totalAbsent: 0,
      percent: null,
      passed: null,
    });
  }

  for (const r of attRecords) {
    const entry = studentAttMap.get(r.student_id);
    if (!entry) continue;
    const mInfo = THAI_MONTHS.find((m) => m.code === r.month_code);
    if (!mInfo) continue;
    const openDays = monthOpenMap.get(r.month_code) || [];
    if (!openDays.includes(r.day_num)) continue;

    if (r.status === '/') {
      entry.byMonth[r.month_code].present += 1;
      entry.totalPresent += 1;
      if (mInfo.term === 1) entry.term1Present += 1;
      else entry.term2Present += 1;
    } else if (r.status === 'ป') {
      entry.byMonth[r.month_code].sick += 1;
      entry.totalSick += 1;
    } else if (r.status === 'ล') {
      entry.byMonth[r.month_code].leave += 1;
      entry.totalLeave += 1;
    } else if (r.status === 'ข') {
      entry.byMonth[r.month_code].absent += 1;
      entry.totalAbsent += 1;
    }
  }

  // Compute attendance percentage against recorded open days (or year open days if term 2 has records)
  for (const st of students) {
    const entry = studentAttMap.get(st.id)!;
    const totalMarked = entry.totalPresent + entry.totalSick + entry.totalLeave + entry.totalAbsent;
    const denom = totalOpenYear > 0 ? totalOpenYear : totalMarked;
    if (denom > 0 && totalMarked > 0) {
      entry.percent = Number(((entry.totalPresent / denom) * 100).toFixed(2));
      entry.passed = entry.percent >= 80;
    }
  }

  // Reading, Characteristics, Activities
  const readingRows = db
    .prepare(`SELECT * FROM reading_assessments WHERE classroom_id = ?`)
    .all(classroomId) as Array<{
    student_id: string;
    q1: number | null;
    q2: number | null;
    q3: number | null;
    q4: number | null;
    q5: number | null;
    note: string;
  }>;
  const readingMap = new Map(readingRows.map((r) => [r.student_id, r]));

  const charRows = db
    .prepare(`SELECT * FROM characteristic_assessments WHERE classroom_id = ?`)
    .all(classroomId) as Array<{ student_id: string; scores: string }>;
  const charMap = new Map(charRows.map((r) => [r.student_id, JSON.parse(r.scores || '{}')]));

  const actRows = db
    .prepare(`SELECT * FROM activity_assessments WHERE classroom_id = ?`)
    .all(classroomId) as Array<{
    student_id: string;
    guidance: string;
    scout: string;
    club: string;
    club_name: string;
    social_service: string;
  }>;
  const actMap = new Map(actRows.map((r) => [r.student_id, r]));

  // Per-student full computation (for ปพ.6 & Pสรุปเกรด)
  const studentReports = students.map((st) => {
    const fullName = `${st.prefix}${st.first_name}  ${st.last_name}`.trim();
    const age = computeAgeYearsMonths(st.birth_date, classroom.school_open_date);

    let totalCreditsAll = 0;
    let weightedGradeSumAll = 0;
    let totalCreditsTerm1 = 0;
    let weightedGradeSumTerm1 = 0;
    let scoreSumAnnual = 0;
    let scoreCountAnnual = 0;

    const subjectResults = subjects.map((subj) => {
      const input = scoreMap.get(`${subj.id}::${st.id}`);
      const res = computeSubjectResult(subj, input);

      if (res.annualGrade !== null) {
        totalCreditsAll += subj.credits;
        weightedGradeSumAll += res.annualGrade * subj.credits;
      }
      if (res.term1Grade !== null) {
        totalCreditsTerm1 += subj.credits;
        weightedGradeSumTerm1 += res.term1Grade * subj.credits;
      }
      if (res.annualTotal !== null) {
        scoreSumAnnual += res.annualTotal;
        scoreCountAnnual += 1;
      }
      return {
        subjectId: subj.id,
        subject_code: subj.subject_code,
        subject_name: subj.subject_name,
        subject_type: subj.subject_type,
        hours_per_year: subj.hours_per_year,
        credits: subj.credits,
        ...res,
      };
    });

    const gpaAnnual = totalCreditsAll > 0 ? Number((weightedGradeSumAll / totalCreditsAll).toFixed(2)) : null;
    const gpaTerm1 = totalCreditsTerm1 > 0 ? Number((weightedGradeSumTerm1 / totalCreditsTerm1).toFixed(2)) : null;
    const avgScorePercent = scoreCountAnnual > 0 ? Number((scoreSumAnnual / scoreCountAnnual).toFixed(2)) : null;

    const readRaw = readingMap.get(st.id) || { q1: null, q2: null, q3: null, q4: null, q5: null, note: '' };
    const reading = computeReadingAssessment(readRaw);

    const charRaw = (charMap.get(st.id) || {}) as Record<string, number | null>;
    const characteristics = computeCharacteristicAssessment(charRaw);

    const actRaw = actMap.get(st.id) || {
      guidance: 'ผ่าน',
      scout: 'ผ่าน',
      club: 'ผ่าน',
      club_name: classroom.club_default_name || '',
      social_service: 'ผ่าน',
    };
    const activityOverall = computeActivitySummary(actRaw);

    return {
      student: st,
      fullName,
      age,
      attendance: studentAttMap.get(st.id)!,
      subjectResults,
      gpaAnnual,
      gpaTerm1,
      avgScorePercent,
      reading: { ...readRaw, ...reading },
      characteristics: { scores: charRaw, ...characteristics },
      activities: { ...actRaw, overall: activityOverall },
    };
  });

  // Grade distribution per subject (for ปพ.5 & Pสรุปแยก)
  const subjectDistributions = subjects.map((subj) => {
    const counts: Record<string, number> = {
      '4': 0,
      '3.5': 0,
      '3': 0,
      '2.5': 0,
      '2': 0,
      '1.5': 0,
      '1': 0,
      '0': 0,
    };
    let scoreSum = 0;
    let scoreCount = 0;
    for (const sr of studentReports) {
      const subRes = sr.subjectResults.find((x) => x.subjectId === subj.id);
      if (subRes && subRes.annualGrade !== null) {
        const key = String(subRes.annualGrade);
        if (key in counts) counts[key] += 1;
      }
      if (subRes && subRes.annualTotal !== null) {
        scoreSum += subRes.annualTotal;
        scoreCount += 1;
      }
    }
    return {
      subjectId: subj.id,
      subject_code: subj.subject_code,
      subject_name: subj.subject_name,
      subject_type: subj.subject_type,
      counts,
      avgScore: scoreCount > 0 ? Number((scoreSum / scoreCount).toFixed(2)) : 0,
    };
  });

  // Summary counts for คุณลักษณะ, การอ่าน, พัฒนาผู้เรียน
  const charCounts = { '3': 0, '2': 0, '1': 0, '0': 0 };
  const readCounts = { '3': 0, '2': 0, '1': 0, '0': 0 };
  const actCounts = { pass: 0, fail: 0 };

  for (const sr of studentReports) {
    if (sr.characteristics.levelCode && sr.characteristics.levelCode in charCounts) {
      charCounts[sr.characteristics.levelCode as keyof typeof charCounts] += 1;
    }
    if (sr.reading.levelCode && sr.reading.levelCode in readCounts) {
      readCounts[sr.reading.levelCode as keyof typeof readCounts] += 1;
    }
    if (sr.activities.overall === 'ผ่าน') actCounts.pass += 1;
    else actCounts.fail += 1;
  }

  // Student enrollment approval stats (ชาย/หญิง/รวม)
  const countGender = (pred: (s: StudentRow) => boolean) => {
    const male = students.filter((s) => s.gender === 'ช' && pred(s)).length;
    const female = students.filter((s) => s.gender === 'ญ' && pred(s)).length;
    return { male, female, total: male + female };
  };

  const enrollmentSummary = {
    inRegistry: countGender(() => true),
    transferredIn: countGender((s) => s.enrollment_status === 'transferred_in'),
    transferredOut: countGender((s) => s.enrollment_status === 'transferred_out'),
    repeat: countGender((s) => s.enrollment_status === 'repeat'),
    promoted: countGender((s) => s.enrollment_status !== 'transferred_out' && s.enrollment_status !== 'repeat'),
  };

  // Suppress unused import check on GRADE_TIERS
  void GRADE_TIERS;

  return {
    schoolProfile: profile,
    classroom,
    attendanceSummaryHeader: {
      totalOpenTerm1,
      totalOpenTerm2,
      totalOpenYear,
      monthOpenCounts: Object.fromEntries(
        THAI_MONTHS.map((m) => [m.code, monthOpenMap.get(m.code)?.length || 0])
      ),
    },
    subjects,
    studentReports,
    subjectDistributions,
    charCounts,
    readCounts,
    actCounts,
    enrollmentSummary,
  };
}
