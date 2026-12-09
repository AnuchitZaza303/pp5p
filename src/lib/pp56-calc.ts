// Pure calculation engine faithfully matching ปพ.5-6 (ป.6).xlsx formulas

export interface UnitDefinition {
  key: string;
  label: string;
  maxScore: number;
}

export interface SubjectConfig {
  id: string;
  sort_order: number;
  subject_code: string;
  subject_name: string;
  learning_area: string;
  hours_per_year: number;
  subject_type: 'พื้นฐาน' | 'เพิ่มเติม';
  credits: number;
  ratio_formative: number;
  ratio_final: number;
  teacher_name?: string;
  term1_units: UnitDefinition[];
  term2_units: UnitDefinition[];
}

export interface SubjectScoreInput {
  term1_unit_scores: Record<string, number | null>;
  term1_final_score: number | null;
  term2_unit_scores: Record<string, number | null>;
  term2_final_score: number | null;
  remedial_grade?: string | null;
  special_status?: string | null;
}

export interface ComputedSubjectResult {
  term1RawSum: number | null;
  term1RawMax: number;
  term1FormativeScaled: number | null;
  term1Final: number | null;
  term1Total: number | null;
  term1Grade: number | null;

  term2RawSum: number | null;
  term2RawMax: number;
  term2FormativeScaled: number | null;
  term2Final: number | null;
  term2Total: number | null;
  term2Grade: number | null;

  annualTotal: number | null;
  annualGrade: number | null;
  finalDisplayGrade: string;
}

export const GRADE_TIERS = [4, 3.5, 3, 2.5, 2, 1.5, 1, 0] as const;

export const THAI_MONTHS = [
  { code: 'พค', name: 'พฤษภาคม', term: 1, monthIndex: 5, daysInMonth: 31 },
  { code: 'มิย', name: 'มิถุนายน', term: 1, monthIndex: 6, daysInMonth: 30 },
  { code: 'กค', name: 'กรกฎาคม', term: 1, monthIndex: 7, daysInMonth: 31 },
  { code: 'สค', name: 'สิงหาคม', term: 1, monthIndex: 8, daysInMonth: 31 },
  { code: 'กย', name: 'กันยายน', term: 1, monthIndex: 9, daysInMonth: 30 },
  { code: 'ตค', name: 'ตุลาคม', term: 1, monthIndex: 10, daysInMonth: 31 },
  { code: 'พย', name: 'พฤศจิกายน', term: 2, monthIndex: 11, daysInMonth: 30 },
  { code: 'ธค', name: 'ธันวาคม', term: 2, monthIndex: 12, daysInMonth: 31 },
  { code: 'มค', name: 'มกราคม', term: 2, monthIndex: 1, daysInMonth: 31 },
  { code: 'กพ', name: 'กุมภาพันธ์', term: 2, monthIndex: 2, daysInMonth: 28 },
  { code: 'มีค', name: 'มีนาคม', term: 2, monthIndex: 3, daysInMonth: 31 },
] as const;

export const LEARNING_AREAS = [
  'ภาษาไทย',
  'คณิตศาสตร์',
  'วิทยาศาสตร์และเทคโนโลยี',
  'สังคมศึกษา ศาสนาและวัฒนธรรม',
  'สุขศึกษาและพลศึกษา',
  'ศิลปะ',
  'การงานอาชีพ',
  'ภาษาต่างประเทศ',
] as const;

export const CHARACTERISTIC_GROUPS = [
  {
    id: 1,
    title: 'รักชาติ ศาสน์ กษัตริย์',
    indicators: [
      { key: '1.1', label: '๑.๑ เป็นพลเมืองดีของชาติ' },
      { key: '1.2', label: '๑.๒ ธำรงไว้ซึ่งความเป็นชาติไทย' },
      { key: '1.3', label: '๑.๓ ศรัทธา ยึดมั่นและปฏิบัติตนตามหลักของศาสนา' },
      { key: '1.4', label: '๑.๔ เคารพเทิดทูนสถาบันพระมหากษัตริย์' },
    ],
  },
  {
    id: 2,
    title: 'ซื่อสัตย์สุจริต',
    indicators: [
      { key: '2.1', label: '๒.๑ ประพฤติตรงตามความเป็นจริงต่อตนเองทั้งทางกาย วาจา ใจ' },
      { key: '2.2', label: '๒.๒ ประพฤติตรงตามความเป็นจริงต่อผู้อื่นทั้งทางกาย วาจา ใจ' },
    ],
  },
  {
    id: 3,
    title: 'มีวินัย',
    indicators: [
      { key: '3.1', label: '๓.๑ ปฏิบัติตามข้อตกลง กฎเกณฑ์ ระเบียบ ข้อบังคับของครอบครัว โรงเรียน และสังคม' },
    ],
  },
  {
    id: 4,
    title: 'ใฝ่เรียนรู้',
    indicators: [
      { key: '4.1', label: '๔.๑ ตั้งใจ เพียรพยายามในการเรียนและเข้าร่วมกิจกรรมการเรียนรู้' },
      { key: '4.2', label: '๔.๒ แสวงหาความรู้จากทั้งภายในและภายนอกโรงเรียน สรุปเป็นองค์ความรู้และนำไปใช้' },
    ],
  },
  {
    id: 5,
    title: 'อยู่อย่างพอเพียง',
    indicators: [
      { key: '5.1', label: '๕.๑ ดำเนินชีวิตอย่างพอประมาณ มีเหตุผล รอบคอบ มีคุณธรรม' },
      { key: '5.2', label: '๕.๒ มีภูมิคุ้มกันในตัวที่ดี ปรับตัวเพื่ออยู่ในสังคมได้อย่างมีความสุข' },
    ],
  },
  {
    id: 6,
    title: 'มุ่งมั่นในการทำงาน',
    indicators: [
      { key: '6.1', label: '๖.๑ ตั้งใจและรับผิดชอบในหน้าที่การงาน' },
      { key: '6.2', label: '๖.๒ ทำงานด้วยความเพียรพยายาม และอดทนเพื่อให้งานสำเร็จตามเป้าหมาย' },
    ],
  },
  {
    id: 7,
    title: 'รักความเป็นไทย',
    indicators: [
      { key: '7.1', label: '๗.๑ ภาคภูมิใจในขนบธรรมเนียมประเพณี ศิลปวัฒนธรรมไทย และมีความกตัญญูกตเวที' },
      { key: '7.2', label: '๗.๒ เห็นคุณค่าและใช้ภาษาไทยในการสื่อสารได้อย่างถูกต้อง เหมาะสม' },
      { key: '7.3', label: '๗.๓ อนุรักษ์ สืบทอดภูมิปัญญาไทย' },
    ],
  },
  {
    id: 8,
    title: 'มีจิตสาธารณะ',
    indicators: [
      { key: '8.1', label: '๘.๑ ช่วยเหลือผู้อื่นด้วยความเต็มใจโดยไม่หวังผลตอบแทน' },
      { key: '8.2', label: '๘.๒ เข้าร่วมกิจกรรมที่เป็นประโยชน์ต่อโรงเรียน ชุมชน และสังคม' },
    ],
  },
] as const;

export const READING_INDICATORS = [
  { key: 'q1', group: 'การอ่าน', label: 'ข้อที่ 1 อ่านเพื่อหาข้อมูลสารสนเทศเสริมประสบการณ์จากสื่อประเภทต่าง ๆ' },
  { key: 'q2', group: 'การอ่าน', label: 'ข้อที่ 2 จับประเด็นสำคัญ เปรียบเทียบ เชื่อมโยงความเป็นเหตุเป็นผล' },
  { key: 'q3', group: 'การคิดวิเคราะห์', label: 'ข้อที่ 3 เชื่อมโยงความสัมพันธ์ของเรื่องราว เหตุการณ์ของเรื่องที่อ่าน' },
  { key: 'q4', group: 'การคิดวิเคราะห์', label: 'ข้อที่ 4 แสดงความคิดเห็นต่อเรื่องที่อ่านโดยมีเหตุผลสนับสนุน' },
  { key: 'q5', group: 'การเขียน', label: 'ข้อที่ 5 ถ่ายทอดความเข้าใจ ความคิดเห็น คุณค่าจากเรื่องที่อ่านโดยการเขียน' },
] as const;

export const DEFAULT_SUBJECTS_P6: Array<{
  subject_code: string;
  subject_name: string;
  learning_area: string;
  hours_per_year: number;
  subject_type: 'พื้นฐาน' | 'เพิ่มเติม';
  ratio_formative: number;
  ratio_final: number;
}> = [
  { subject_code: 'ท16101', subject_name: 'ภาษาไทย', learning_area: 'ภาษาไทย', hours_per_year: 160, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'ค16101', subject_name: 'คณิตศาสตร์', learning_area: 'คณิตศาสตร์', hours_per_year: 160, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'ว16101', subject_name: 'วิทยาศาสตร์และเทคโนโลยี', learning_area: 'วิทยาศาสตร์และเทคโนโลยี', hours_per_year: 120, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'ส16101', subject_name: 'สังคมศึกษา ศาสนาและวัฒนธรรม', learning_area: 'สังคมศึกษา ศาสนาและวัฒนธรรม', hours_per_year: 80, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'ส16102', subject_name: 'ประวัติศาสตร์', learning_area: 'สังคมศึกษา ศาสนาและวัฒนธรรม', hours_per_year: 40, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'พ16101', subject_name: 'สุขศึกษาและพลศึกษา', learning_area: 'สุขศึกษาและพลศึกษา', hours_per_year: 80, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'ศ16101', subject_name: 'ศิลปะ', learning_area: 'ศิลปะ', hours_per_year: 80, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'ง16101', subject_name: 'การงานอาชีพ', learning_area: 'การงานอาชีพ', hours_per_year: 40, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'อ16101', subject_name: 'ภาษาอังกฤษ', learning_area: 'ภาษาต่างประเทศ', hours_per_year: 80, subject_type: 'พื้นฐาน', ratio_formative: 70, ratio_final: 30 },
  { subject_code: 'ส16202', subject_name: 'ป้องกันการทุจริต', learning_area: 'สังคมศึกษา ศาสนาและวัฒนธรรม', hours_per_year: 40, subject_type: 'เพิ่มเติม', ratio_formative: 70, ratio_final: 30 },
];

export function scoreToGrade(score: number | null): number | null {
  if (score === null || Number.isNaN(score)) return null;
  if (score >= 79.5) return 4;
  if (score >= 74.5) return 3.5;
  if (score >= 69.5) return 3;
  if (score >= 64.5) return 2.5;
  if (score >= 59.5) return 2;
  if (score >= 54.5) return 1.5;
  if (score >= 49.5) return 1;
  return 0;
}

export function roundHalfUp(val: number): number {
  return Math.round(val);
}

export function computeTermScores(
  units: UnitDefinition[],
  unitScores: Record<string, number | null>,
  finalScore: number | null,
  ratioFormative: number
): {
  rawSum: number | null;
  rawMax: number;
  formativeScaled: number | null;
  finalVal: number | null;
  total: number | null;
  grade: number | null;
} {
  const rawMax = units.reduce((acc, u) => acc + (Number(u.maxScore) || 0), 0);
  let hasAnyUnit = false;
  let rawSum = 0;
  for (const u of units) {
    const v = unitScores[u.key];
    if (v !== null && v !== undefined && !Number.isNaN(Number(v))) {
      hasAnyUnit = true;
      rawSum += Number(v);
    }
  }
  const hasFinal = finalScore !== null && finalScore !== undefined && !Number.isNaN(Number(finalScore));
  const finalVal = hasFinal ? Number(finalScore) : null;

  let formativeScaled: number | null = null;
  if (hasAnyUnit) {
    if (rawMax > 0) {
      formativeScaled = roundHalfUp((rawSum * ratioFormative) / rawMax);
    } else {
      formativeScaled = roundHalfUp(rawSum);
    }
  }

  let total: number | null = null;
  if (formativeScaled !== null || finalVal !== null) {
    total = (formativeScaled ?? 0) + (finalVal ?? 0);
  }
  const grade = scoreToGrade(total);

  return {
    rawSum: hasAnyUnit ? rawSum : null,
    rawMax,
    formativeScaled,
    finalVal,
    total,
    grade,
  };
}

export function computeSubjectResult(subject: SubjectConfig, input?: SubjectScoreInput): ComputedSubjectResult {
  const safeInput: SubjectScoreInput = input || {
    term1_unit_scores: {},
    term1_final_score: null,
    term2_unit_scores: {},
    term2_final_score: null,
  };

  const t1 = computeTermScores(
    subject.term1_units,
    safeInput.term1_unit_scores || {},
    safeInput.term1_final_score,
    subject.ratio_formative
  );
  const t2 = computeTermScores(
    subject.term2_units,
    safeInput.term2_unit_scores || {},
    safeInput.term2_final_score,
    subject.ratio_formative
  );

  let annualTotal: number | null = null;
  if (t1.total !== null && t2.total !== null) {
    annualTotal = roundHalfUp((t1.total + t2.total) / 2);
  } else if (t1.total !== null) {
    annualTotal = t1.total;
  } else if (t2.total !== null) {
    annualTotal = t2.total;
  }

  const annualGrade = scoreToGrade(annualTotal);
  let finalDisplayGrade = annualGrade !== null ? String(annualGrade) : '';
  if (safeInput.special_status) {
    finalDisplayGrade = safeInput.special_status;
  } else if (safeInput.remedial_grade) {
    finalDisplayGrade = safeInput.remedial_grade;
  }

  return {
    term1RawSum: t1.rawSum,
    term1RawMax: t1.rawMax,
    term1FormativeScaled: t1.formativeScaled,
    term1Final: t1.finalVal,
    term1Total: t1.total,
    term1Grade: t1.grade,

    term2RawSum: t2.rawSum,
    term2RawMax: t2.rawMax,
    term2FormativeScaled: t2.formativeScaled,
    term2Final: t2.finalVal,
    term2Total: t2.total,
    term2Grade: t2.grade,

    annualTotal,
    annualGrade,
    finalDisplayGrade,
  };
}

export function qualityLevelFromAvg(avg: number | null): { code: '3' | '2' | '1' | '0' | ''; label: string } {
  if (avg === null || Number.isNaN(avg)) return { code: '', label: '' };
  if (avg >= 2.5) return { code: '3', label: 'ดีเยี่ยม' };
  if (avg >= 1.5) return { code: '2', label: 'ดี' };
  if (avg >= 1) return { code: '1', label: 'ผ่าน' };
  return { code: '0', label: 'ไม่ผ่าน' };
}

export function computeReadingAssessment(row: {
  q1: number | null;
  q2: number | null;
  q3: number | null;
  q4: number | null;
  q5: number | null;
}) {
  const vals = [row.q1, row.q2, row.q3, row.q4, row.q5];
  if (vals.some((v) => v === null || v === undefined)) {
    return { readingAvg: null, thinkingAvg: null, writingScore: null, overallAvg: null, levelCode: '', levelLabel: '' };
  }
  const readingAvg = (Number(row.q1) + Number(row.q2)) / 2;
  const thinkingAvg = (Number(row.q3) + Number(row.q4)) / 2;
  const writingScore = Number(row.q5);
  const overallAvg = (readingAvg + thinkingAvg + writingScore) / 3;
  const { code, label } = qualityLevelFromAvg(overallAvg);
  return {
    readingAvg,
    thinkingAvg,
    writingScore,
    overallAvg,
    levelCode: code,
    levelLabel: label,
  };
}

export function computeCharacteristicAssessment(scores: Record<string, number | null>) {
  const groupAverages: Record<number, number | null> = {};
  let sumGroups = 0;
  let countGroups = 0;

  for (const g of CHARACTERISTIC_GROUPS) {
    const vals = g.indicators
      .map((ind) => scores[ind.key])
      .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(Number(v)));
    if (vals.length === g.indicators.length && vals.length > 0) {
      const avg = vals.reduce((a, b) => a + Number(b), 0) / vals.length;
      groupAverages[g.id] = avg;
      sumGroups += avg;
      countGroups++;
    } else {
      groupAverages[g.id] = null;
    }
  }

  const overallAvg = countGroups === CHARACTERISTIC_GROUPS.length ? sumGroups / countGroups : null;
  const { code, label } = qualityLevelFromAvg(overallAvg);
  return {
    groupAverages,
    overallAvg,
    levelCode: code,
    levelLabel: label,
  };
}

export function computeActivitySummary(row: {
  guidance: string;
  scout: string;
  club: string;
  social_service: string;
}): 'ผ่าน' | 'ไม่ผ่าน' {
  const allPass =
    row.guidance === 'ผ่าน' &&
    row.scout === 'ผ่าน' &&
    row.club === 'ผ่าน' &&
    row.social_service === 'ผ่าน';
  return allPass ? 'ผ่าน' : 'ไม่ผ่าน';
}

// Parse DD/MM/YYYY (BE or CE) and compute age (years, months) at reference ISO date YYYY-MM-DD
export function parseThaiDateToCE(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const clean = dateStr.trim();
  // Match DD/MM/YYYY
  const m = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (y > 2400) y -= 543;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  // Match YYYY-MM-DD
  const iso = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    let y = Number(iso[1]);
    if (y > 2400) y -= 543;
    const mo = Number(iso[2]);
    const d = Number(iso[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  return null;
}

export function computeAgeYearsMonths(
  birthDateStr: string | null | undefined,
  refDateStr: string | null | undefined
): { years: number | null; months: number | null; label: string } {
  const birth = parseThaiDateToCE(birthDateStr);
  const ref = parseThaiDateToCE(refDateStr);
  if (!birth || !ref || ref < birth) {
    return { years: null, months: null, label: '-' };
  }
  let years = ref.getUTCFullYear() - birth.getUTCFullYear();
  let months = ref.getUTCMonth() - birth.getUTCMonth();
  const days = ref.getUTCDate() - birth.getUTCDate();
  if (days < 0) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, label: `${years}/${months}` };
}
