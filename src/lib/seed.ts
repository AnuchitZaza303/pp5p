import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { execSql, queryOne, queryRows } from './db/mysql';
import { registerSchoolWithAdmin } from './db/system';

let seedPromise: Promise<void> | null = null;

export async function ensureDemoSeedData(): Promise<void> {
  if (seedPromise) {
    await seedPromise;
    return;
  }

  seedPromise = (async () => {
    const existing = await queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM schools`);
    if ((existing?.cnt ?? 0) > 0) return;

    const now = new Date().toISOString();

    // 1. Demo School 1: โรงเรียนวัดสฎางค์
    const { school: s1 } = await registerSchoolWithAdmin({
      id: '10000000-0000-4000-8000-000000000101',
      admin_id: '20000000-0000-4000-8000-000000000101',
      school_code: '1014310057',
      name: 'โรงเรียนวัดสฎางค์',
      folder_name: 'sadang',
      slug: 'sadang',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาพระนครศรีอยุธยา เขต 1',
      subdistrict: 'ท่าเจ้าสนุก',
      district: 'ท่าเรือ',
      province: 'พระนครศรีอยุธยา',
      admin_username: 'admin_watsadang',
      admin_password: 'password123',
      admin_full_name: 'นางอรนุช พืชกมุท',
      admin_email: 'admin@watsadang.ac.th',
      admin_position: 'หัวหน้างานวิชาการ / แอดมินโรงเรียน',
    });

    await execSql(
      `INSERT IGNORE INTO users (id, school_id, username, full_name, email, role, position, assigned_class_ids, password_hash, is_active, created_at, updated_at)
       VALUES ('20000000-0000-4000-8000-000000000102', ?, 'teacher_watsadang', 'ครูประจำชั้น ป.6 (วัดสฎางค์)', 'teacher@watsadang.ac.th', 'teacher', 'ครูประจำชั้น ป.6', '[]', ?, 1, ?, ?)`,
      [s1.id, bcrypt.hashSync('password123', 10), now, now]
    );

    const classroom = (await queryOne<{ id: string }>(
      `SELECT id FROM classrooms WHERE school_id = ? LIMIT 1`,
      [s1.id]
    ))!;

    await execSql(
      `UPDATE classrooms SET
        academic_year = '2568',
        grade_level = 'ประถมศึกษาปีที่ 6',
        room_name = '1',
        school_open_date = '2025-05-16',
        approval_day = '31',
        approval_month = 'มีนาคม',
        approval_year = '2569',
        head_academic_name = 'นางอรนุช พืชกมุท',
        head_academic_position = 'หัวหน้างานวิชาการ',
        director_name = 'นางสาวณัฐชา มังกะลัง',
        director_position = 'ผู้อำนวยการโรงเรียน',
        director_acting_note = 'รักษาการในตำแหน่งผู้อำนวยการโรงเรียนวัดสฎางค์',
        homeroom_teacher_1_name = 'นางอรนุช พืชกมุท',
        homeroom_teacher_1_pos = 'ครู'
      WHERE id = ?`,
      [classroom.id]
    );

    const sampleStudents = [
      {
        roll_no: 1,
        student_code: '2304',
        national_id: '1328900156310',
        gender: 'ช',
        prefix: 'เด็กชาย',
        first_name: 'นราธิป',
        last_name: 'เหล่าเก้า',
        birth_date: '30/07/2557',
        house_no: '70/6',
        moo: '4',
        road: '-',
        subdistrict: 'ท่าเจ้าสนุก',
        district: 'ท่าเรือ',
        province: 'พระนครศรีอยุธยา',
        postal_code: '13130',
        father_prefix: 'นาย',
        father_first_name: 'สุนันทชัย',
        father_last_name: 'เหล่าเก้า',
        mother_prefix: 'นางสาว',
        mother_first_name: 'สุนิษา',
        mother_last_name: 'เจริญพันธ์',
        guardian_prefix: 'นางสาว',
        guardian_first_name: 'สุนิษา',
        guardian_last_name: 'เจริญพันธ์',
        guardian_relation: 'มารดา',
        guardian_phone: '081-234-5678',
      },
      {
        roll_no: 2,
        student_code: '2318',
        national_id: '1149700117534',
        gender: 'ช',
        prefix: 'เด็กชาย',
        first_name: 'สรยุทธ',
        last_name: 'พรายแก้ว',
        birth_date: '29/01/2558',
        house_no: '734/1',
        moo: '0',
        road: 'เทศบาล4',
        subdistrict: 'ท่าเรือ',
        district: 'ท่าเรือ',
        province: 'พระนครศรีอยุธยา',
        postal_code: '13130',
        father_prefix: 'นาย',
        father_first_name: 'สมพร',
        father_last_name: 'แฝงด่านกลาง',
        mother_prefix: 'นางสาว',
        mother_first_name: 'สุวรรณี',
        mother_last_name: 'พรายแก้ว',
        guardian_prefix: 'นางสาว',
        guardian_first_name: 'สุวรรณี',
        guardian_last_name: 'พรายแก้ว',
        guardian_relation: 'มารดา',
        guardian_phone: '089-876-5432',
      },
      {
        roll_no: 3,
        student_code: '2316',
        national_id: '0019961015428',
        gender: 'ญ',
        prefix: 'เด็กหญิง',
        first_name: 'เจนจิรา',
        last_name: 'สุขใจ',
        birth_date: '03/07/2557',
        house_no: '39/1',
        moo: '6',
        road: '-',
        subdistrict: 'ท่าเจ้าสนุก',
        district: 'ท่าเรือ',
        province: 'พระนครศรีอยุธยา',
        postal_code: '13130',
        father_prefix: 'นาย',
        father_first_name: 'โอ',
        father_last_name: 'สุขใจ',
        mother_prefix: 'นาง',
        mother_first_name: 'รัตน์',
        mother_last_name: 'สุขใจ',
        guardian_prefix: 'นาง',
        guardian_first_name: 'รัตน์',
        guardian_last_name: 'สุขใจ',
        guardian_relation: 'มารดา',
        guardian_phone: '086-111-2233',
      },
    ];

    const studentIds: string[] = [];
    for (const st of sampleStudents) {
      const sid = crypto.randomUUID();
      studentIds.push(sid);
      await execSql(
        `INSERT INTO students (
          id, school_id, classroom_id, roll_no, student_code, national_id, gender, prefix, first_name, last_name, birth_date,
          house_no, moo, road, subdistrict, district, province, postal_code,
          father_prefix, father_first_name, father_last_name,
          mother_prefix, mother_first_name, mother_last_name,
          guardian_prefix, guardian_first_name, guardian_last_name, guardian_relation, guardian_phone,
          enrollment_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'normal', ?, ?)`,
        [
          sid,
          s1.id,
          classroom.id,
          st.roll_no,
          st.student_code,
          st.national_id,
          st.gender,
          st.prefix,
          st.first_name,
          st.last_name,
          st.birth_date,
          st.house_no,
          st.moo,
          st.road,
          st.subdistrict,
          st.district,
          st.province,
          st.postal_code,
          st.father_prefix,
          st.father_first_name,
          st.father_last_name,
          st.mother_prefix,
          st.mother_first_name,
          st.mother_last_name,
          st.guardian_prefix,
          st.guardian_first_name,
          st.guardian_last_name,
          st.guardian_relation,
          st.guardian_phone,
          now,
          now,
        ]
      );
    }

    const subjects = await queryRows<{ id: string; sort_order: number }>(
      `SELECT id, sort_order FROM subjects WHERE classroom_id = ? ORDER BY sort_order`,
      [classroom.id]
    );

    for (let sIdx = 0; sIdx < studentIds.length; sIdx++) {
      const sid = studentIds[sIdx];
      for (let subjIdx = 0; subjIdx < subjects.length; subjIdx++) {
        const subj = subjects[subjIdx];
        const baseUnit = 15 + ((sIdx * 2 + subjIdx) % 6);
        const t1Units = {
          t1_1: baseUnit,
          t1_2: Math.min(20, baseUnit + 1),
          t1_3: Math.max(12, baseUnit - 1),
          t1_4: baseUnit,
          t1_5: Math.min(20, baseUnit + 2),
        };
        const t2Units = {
          t2_1: Math.min(20, baseUnit + 1),
          t2_2: baseUnit,
          t2_3: baseUnit,
          t2_4: Math.min(20, baseUnit + 1),
          t2_5: baseUnit,
        };
        const t1Final = 21 + ((sIdx * 3 + subjIdx) % 8);
        const t2Final = 22 + ((sIdx * 2 + subjIdx) % 7);
        await execSql(
          `INSERT INTO subject_scores (id, school_id, classroom_id, subject_id, student_id, term1_unit_scores, term1_final_score, term2_unit_scores, term2_final_score)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            s1.id,
            classroom.id,
            subj.id,
            sid,
            JSON.stringify(t1Units),
            t1Final,
            JSON.stringify(t2Units),
            t2Final,
          ]
        );
      }

      const rq = sIdx === 0 ? 3 : sIdx === 1 ? 2 : 3;
      await execSql(
        `INSERT INTO reading_assessments (id, school_id, classroom_id, student_id, q1, q2, q3, q4, q5, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '')`,
        [crypto.randomUUID(), s1.id, classroom.id, sid, rq, rq, rq, Math.max(2, rq - 1), rq]
      );

      const charScores: Record<string, number> = {};
      ['1.1','1.2','1.3','1.4','2.1','2.2','3.1','4.1','4.2','5.1','5.2','6.1','6.2','7.1','7.2','7.3','8.1','8.2'].forEach(
        (k) => {
          charScores[k] = sIdx === 1 ? 2 : 3;
        }
      );
      await execSql(
        `INSERT INTO characteristic_assessments (id, school_id, classroom_id, student_id, scores) VALUES (?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), s1.id, classroom.id, sid, JSON.stringify(charScores)]
      );

      await execSql(
        `INSERT INTO activity_assessments (id, school_id, classroom_id, student_id, guidance, scout, club, club_name, social_service)
         VALUES (?, ?, ?, ?, 'ผ่าน', 'ผ่าน', 'ผ่าน', '( Sudoku )', 'ผ่าน')`,
        [crypto.randomUUID(), s1.id, classroom.id, sid]
      );
    }

    const mayRow = await queryOne<{ open_days: string }>(
      `SELECT open_days FROM attendance_months WHERE classroom_id = ? AND month_code = 'พค'`,
      [classroom.id]
    );
    if (mayRow) {
      const openDays = JSON.parse(mayRow.open_days) as number[];
      for (let sIdx = 0; sIdx < studentIds.length; sIdx++) {
        const sid = studentIds[sIdx];
        for (let dIdx = 0; dIdx < openDays.length; dIdx++) {
          const d = openDays[dIdx];
          const status = sIdx === 1 && dIdx === 2 ? 'ป' : '/';
          await execSql(
            `INSERT INTO attendance_records (id, school_id, classroom_id, student_id, month_code, day_num, status)
             VALUES (?, ?, ?, ?, 'พค', ?, ?)`,
            [crypto.randomUUID(), s1.id, classroom.id, sid, d, status]
          );
        }
      }
    }

    // 2. Demo School 2: โรงเรียนสาธิตพัฒนาวิทยา
    const { school: s2 } = await registerSchoolWithAdmin({
      id: '10000000-0000-4000-8000-000000000201',
      admin_id: '20000000-0000-4000-8000-000000000201',
      school_code: '1010000099',
      name: 'โรงเรียนสาธิตพัฒนาวิทยา',
      folder_name: 'sathitphatthana',
      slug: 'sathitphatthana',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษากรุงเทพมหานคร',
      subdistrict: 'ลาดยาว',
      district: 'จตุจักร',
      province: 'กรุงเทพมหานคร',
      admin_username: 'admin_satit',
      admin_password: 'password123',
      admin_full_name: 'นายธนกฤต วัฒนากูล',
      admin_email: 'admin@satit.ac.th',
      admin_position: 'รองผู้อำนวยการฝ่ายวิชาการ',
    });

    const classroom2 = (await queryOne<{ id: string }>(
      `SELECT id FROM classrooms WHERE school_id = ? LIMIT 1`,
      [s2.id]
    ))!;

    await execSql(
      `INSERT INTO students (
        id, school_id, classroom_id, roll_no, student_code, national_id, gender, prefix, first_name, last_name, birth_date,
        house_no, moo, road, subdistrict, district, province, postal_code,
        guardian_prefix, guardian_first_name, guardian_last_name, guardian_relation, guardian_phone,
        enrollment_status, created_at, updated_at
      ) VALUES (?, ?, ?, 1, '5001', '1100501234567', 'ญ', 'เด็กหญิง', 'พิมพ์ชนก', 'รักเรียน', '12/08/2557', '99/1', '1', 'พหลโยธิน', 'ลาดยาว', 'จตุจักร', 'กรุงเทพมหานคร', '10900', 'นาง', 'มาลี', 'รักเรียน', 'มารดา', '081-999-0000', 'normal', ?, ?)`,
      [crypto.randomUUID(), s2.id, classroom2.id, now, now]
    );
  })();

  try {
    await seedPromise;
  } catch (err) {
    seedPromise = null;
    throw err;
  }
}
