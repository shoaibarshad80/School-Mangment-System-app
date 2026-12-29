// ═══════════════════════════════════════════════════════════════
// Demo data pack — ONLY for the pre-installed demo school (t_default).
//
// Gives every starter account something real to look at:
//   teacher@demo.edu → Ms. Ayesha Malik (tch_demo_01) with classes
//   student@demo.edu → Ayaan Khan (s_demo_01), Grade 5-A
//   parent@demo.edu  → father of Ayaan (s_demo_01) + Zoya (s_demo_03)
//
// The pack adds:
//   • 10 students across the starter classes   (s_demo_01 … s_demo_10)
//   • 4 teachers with subjects/classes         (tch_demo_01 … tch_demo_04)
//   • 20 weekdays of attendance per student
//   • one Mid-Term exam + marks for every demo student/subject
//   • homework (assignments) for the demo classes
//   • fee receipts for the last two months (+ realistic dues)
//   • 4 notices (one per audience)
//   • default website content for the school's public site
//
// Idempotent + non-destructive: every record has a fixed ID and is
// appended only when missing. Real schools (other tenants) are never
// touched, and any data the admin already synced is preserved.
// ═══════════════════════════════════════════════════════════════

import type Database from "better-sqlite3";

// The demo tenant uses the LEGACY unprefixed keys (see tenant.ts).
const K = {
  students: "students",
  teachers: "teachers",
  classes: "classes",
  attendance: "attendanceRecords",
  feeCollections: "feeCollections",
  moduleData: "moduleData",
  website: "website",
};

function loadJSON(db: Database.Database, key: string, fallback: any): any {
  try {
    const row = db.prepare(`SELECT value FROM app_state WHERE key = ?`).get(key) as { value: string } | undefined;
    if (!row) return fallback;
    return JSON.parse(row.value);
  } catch {
    return fallback;
  }
}

function saveJSON(db: Database.Database, key: string, value: any): void {
  db.prepare(
    `INSERT OR REPLACE INTO app_state (key, value, updated_at) VALUES (?, ?, datetime('now'))`
  ).run(key, JSON.stringify(value));
}

// ─── Demo records (fixed IDs so links survive across boots) ───

const DEMO_TEACHERS = [
  {
    id: "tch_demo_01", name: "Ms. Ayesha Malik", gender: "Female",
    designation: "Senior Teacher", qualification: "M.Sc Mathematics",
    subjects: ["Mathematics", "Science"], classes: ["Grade 5", "Grade 4", "Grade 2"],
    monthlySalary: 42000, joiningDate: "2019-03-01", phone: "0300-1112233", cnic: "35201-1111111-1",
  },
  {
    id: "tch_demo_02", name: "Mr. Bilal Hussain", gender: "Male",
    designation: "Teacher", qualification: "M.A English",
    subjects: ["English", "Social Studies"], classes: ["Grade 5", "Grade 3", "Grade 1"],
    monthlySalary: 38000, joiningDate: "2020-08-15", phone: "0301-2223344", cnic: "35201-2222222-2",
  },
  {
    id: "tch_demo_03", name: "Ms. Sana Tariq", gender: "Female",
    designation: "Teacher", qualification: "B.Ed, M.A Urdu",
    subjects: ["Urdu", "Islamiat"], classes: ["Grade 4", "Grade 2", "Prep"],
    monthlySalary: 35000, joiningDate: "2021-04-10", phone: "0302-3334455", cnic: "35201-3333333-3",
  },
  {
    id: "tch_demo_04", name: "Mr. Kamran Ali", gender: "Male",
    designation: "Junior Teacher", qualification: "B.Sc",
    subjects: ["Science", "Mathematics"], classes: ["Grade 3", "Grade 1", "Nursery"],
    monthlySalary: 30000, joiningDate: "2022-07-01", phone: "0303-4445566", cnic: "35201-4444444-4",
  },
];

interface DemoStudent {
  id: string; name: string; cls: string; sec: string; gender: "Male" | "Female";
  father: string; fatherPhone: string; monthlyFee: number;
  feePaidThisMonth: boolean; outstanding: number; rollNo: string;
}

const DEMO_STUDENTS: DemoStudent[] = [
  { id: "s_demo_01", name: "Ayaan Khan",     cls: "Grade 5", sec: "A", gender: "Male",   father: "Imran Khan",     fatherPhone: "0321-1112223", monthlyFee: 3000, feePaidThisMonth: true,  outstanding: 0,    rollNo: "501" },
  { id: "s_demo_02", name: "Fatima Noor",    cls: "Grade 5", sec: "A", gender: "Female", father: "Noor Muhammad",  fatherPhone: "0321-2223334", monthlyFee: 3000, feePaidThisMonth: false, outstanding: 3000, rollNo: "502" },
  { id: "s_demo_03", name: "Zoya Khan",      cls: "Grade 3", sec: "A", gender: "Female", father: "Imran Khan",     fatherPhone: "0321-1112223", monthlyFee: 2800, feePaidThisMonth: true,  outstanding: 0,    rollNo: "301" },
  { id: "s_demo_04", name: "Hassan Ali",     cls: "Grade 3", sec: "B", gender: "Male",   father: "Ali Khan",       fatherPhone: "0321-3334445", monthlyFee: 2800, feePaidThisMonth: true,  outstanding: 0,    rollNo: "302" },
  { id: "s_demo_05", name: "Mahnoor Sheikh", cls: "Grade 2", sec: "A", gender: "Female", father: "Sheikh Adeel",   fatherPhone: "0321-4445556", monthlyFee: 2500, feePaidThisMonth: false, outstanding: 2500, rollNo: "201" },
  { id: "s_demo_06", name: "Bilal Ahmed",    cls: "Grade 2", sec: "B", gender: "Male",   father: "Ahmed Raza",     fatherPhone: "0321-5556667", monthlyFee: 2500, feePaidThisMonth: true,  outstanding: 0,    rollNo: "202" },
  { id: "s_demo_07", name: "Hafsah Iqbal",   cls: "Grade 1", sec: "A", gender: "Female", father: "Iqbal Hussain",  fatherPhone: "0321-6667778", monthlyFee: 2500, feePaidThisMonth: true,  outstanding: 0,    rollNo: "101" },
  { id: "s_demo_08", name: "Umar Farooq",    cls: "Grade 1", sec: "B", gender: "Male",   father: "Farooq Azam",    fatherPhone: "0321-7778889", monthlyFee: 2500, feePaidThisMonth: true,  outstanding: 0,    rollNo: "102" },
  { id: "s_demo_09", name: "Areesha Tariq",  cls: "Prep",    sec: "A", gender: "Female", father: "Tariq Mehmood",  fatherPhone: "0321-8889990", monthlyFee: 2200, feePaidThisMonth: true,  outstanding: 0,    rollNo: "001" },
  { id: "s_demo_10", name: "Saad Hassan",    cls: "Nursery", sec: "A", gender: "Male",   father: "Hassan Javed",   fatherPhone: "0321-9990001", monthlyFee: 2000, feePaidThisMonth: true,  outstanding: 0,    rollNo: "002" },
];

const DEMO_NOTICE_ROWS = [
  { id: "N_demo_1", title: "Winter uniform from Monday", audience: "all",
    body: "All students must come in the complete winter uniform starting Monday. Navy sweaters and school jackets are available at the school store." },
  { id: "N_demo_2", title: "Parent–Teacher Meeting — Saturday 10 AM", audience: "parents",
    body: "The termly Parent–Teacher Meeting will be held this Saturday at 10:00 AM in the main hall. Class teachers will share mid-term results and progress reports." },
  { id: "N_demo_3", title: "Mid-term result cards released", audience: "students",
    body: "Mid-term result cards are now available. Collect yours from your class teacher, and get it signed by your guardian within one week." },
  { id: "N_demo_4", title: "Staff meeting after dismissal", audience: "teachers",
    body: "All teaching staff are requested to attend the coordination meeting tomorrow after dismissal in the staff room. Agenda: exam schedule and result entry deadlines." },
];

const DEMO_WEBSITE = {
  tagline: "Rooted in knowledge, growing in character",
  motto: "Learn · Lead · Serve",
  about:
    "Demo Public School has been serving families since 1998 with a simple promise: every child known, every child challenged, every child cared for. Our classrooms blend strong academics with character building, sports and technology — so students leave us confident, curious and kind.",
  principalMessage:
    "Dear parents, choosing a school is choosing a community. At Demo Public School your child joins a community of dedicated teachers, small class sizes and a curriculum that builds both skills and character. We would love to show you around — book a visit any school day.",
  principalName: "Principal (Demo)",
  phone: "+92 300 1234567",
  email: "info@demopublicschool.edu",
  address: "12-A Main Boulevard, Gulberg III, Lahore",
  established: "1998",
  facilities: ["Science & Computer Labs", "Library", "Sports Ground", "Transport Service", "First-Aid Room", "Air-Conditioned Classrooms"],
  showFees: true,
};

// ─── Helpers ───

/** Last N weekdays ending today, oldest first (YYYY-MM-DD). */
function lastWeekdays(n: number): string[] {
  const days: string[] = [];
  const d = new Date();
  while (days.length < n) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) days.push(d.toISOString().slice(0, 10));
    d.setDate(d.getDate() - 1);
  }
  return days.reverse();
}

function studentRecord(s: DemoStudent, today: string) {
  return {
    id: s.id,
    rollNo: s.rollNo,
    name: s.name,
    class: s.cls,
    section: s.sec,
    gender: s.gender,
    dob: "2015-04-12",
    cnic: "",
    bloodGroup: "B+",
    religion: "Islam",
    nationality: "Pakistani",
    address: DEMO_WEBSITE.address,
    fatherName: s.father,
    fatherCnic: "",
    fatherPhone: s.fatherPhone,
    fatherOccupation: "Business",
    motherName: "",
    motherPhone: "",
    motherOccupation: "",
    guardianName: s.father,
    guardianPhone: s.fatherPhone,
    guardianRelation: "Father",
    primaryContact: "father",
    emergencyContact: s.fatherPhone,
    emergencyName: s.father,
    medicalConditions: "",
    allergies: "",
    previousSchool: "",
    admissionDate: "2024-04-01",
    monthlyFee: s.monthlyFee,
    status: "Active",
    academicStatus: "Continuing",
    attendancePct: 94,
    feePaidThisMonth: s.feePaidThisMonth,
    lastPaidMonth: s.feePaidThisMonth ? today.slice(0, 7) : "",
    outstandingAmount: s.outstanding,
    isHosteller: false,
    transport: false,
  };
}

function teacherRecord(t: (typeof DEMO_TEACHERS)[number]) {
  return {
    id: t.id,
    name: t.name,
    cnic: t.cnic,
    designation: t.designation,
    qualification: t.qualification,
    subjects: t.subjects,
    classes: t.classes,
    monthlySalary: t.monthlySalary,
    joiningDate: t.joiningDate,
    phone: t.phone,
    gender: t.gender,
    attendance: { present: 20, late: 0, halfDay: 0, absent: 0, leave: 0 },
  };
}

// ─── Main entry ───

export function seedDemoSchool(db: Database.Database): void {
  try {
    const today = new Date().toISOString().slice(0, 10);

    // ── 1. Students (append missing demo records, keep existing data) ──
    const students = loadJSON(db, K.students, []);
    if (!Array.isArray(students)) return; // unexpected shape — don't touch
    let studentsChanged = false;
    for (const s of DEMO_STUDENTS) {
      if (!students.some((x: any) => x?.id === s.id)) {
        students.push(studentRecord(s, today));
        studentsChanged = true;
      }
    }
    if (studentsChanged) saveJSON(db, K.students, students);

    // ── 2. Teachers ──
    const teachers = loadJSON(db, K.teachers, []);
    if (Array.isArray(teachers)) {
      let teachersChanged = false;
      for (const t of DEMO_TEACHERS) {
        if (!teachers.some((x: any) => x?.id === t.id)) {
          teachers.push(teacherRecord(t));
          teachersChanged = true;
        }
      }
      if (teachersChanged) saveJSON(db, K.teachers, teachers);
    }

    // ── 3. Attendance — 20 weekdays per demo student ──
    const attendance = loadJSON(db, K.attendance, []);
    if (Array.isArray(attendance)) {
      const days = lastWeekdays(20);
      const pattern = ["Present", "Present", "Present", "Present", "Late", "Present", "Present", "Absent", "Present", "Present"];
      let attChanged = false;
      DEMO_STUDENTS.forEach((s, si) => {
        days.forEach((date, di) => {
          const id = `attd_demo_${si + 1}_${date}`;
          if (attendance.some((r: any) => r?.id === id)) return;
          // deterministic pseudo-random status so a few students look realistic
          const status = pattern[(si * 7 + di * 3) % pattern.length];
          attendance.push({
            id, studentId: s.id, date, status,
            markedBy: "Ms. Ayesha Malik", markedAt: `${date}T08:30:00.000Z`,
          });
          attChanged = true;
        });
      });
      if (attChanged) saveJSON(db, K.attendance, attendance);
    }

    // ── 4. Exam + marks + homework (inside moduleData) ──
    const moduleData = loadJSON(db, K.moduleData, {});
    if (moduleData && typeof moduleData === "object" && !Array.isArray(moduleData)) {
      const exams = Array.isArray(moduleData["exams"]) ? moduleData["exams"] : [];
      const midStart = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
      const midEnd = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
      if (!exams.some((e: any) => e?.id === "exam_demo_mid")) {
        exams.push({
          id: "exam_demo_mid", name: "Mid-Term Examination", type: "Mid-Term",
          startDate: midStart, endDate: midEnd,
          classes: ["Grade 5", "Grade 4", "Grade 3", "Grade 2", "Grade 1"],
        });
        moduleData["exams"] = exams;
      }

      const marks = Array.isArray(moduleData["marks"]) ? moduleData["marks"] : [];
      const subjects = loadJSON(db, "subjects", ["English", "Mathematics", "Science", "Urdu", "Islamiat", "Social Studies"]);
      let marksChanged = false;
      DEMO_STUDENTS.forEach((s, si) => {
        subjects.forEach((subj: string, mi: number) => {
          const id = `mk_demo_${si + 1}_${mi}`;
          if (marks.some((m: any) => m?.id === id)) return;
          const obtained = 62 + ((si * 13 + mi * 29) % 34); // 62–95, deterministic
          marks.push({
            id, examId: "exam_demo_mid", studentId: s.id, subject: subj,
            obtained, total: 100, enteredBy: "Ms. Ayesha Malik",
          });
          marksChanged = true;
        });
      });
      if (marksChanged) moduleData["marks"] = marks;

      const assignments = Array.isArray(moduleData["assignments"]) ? moduleData["assignments"] : [];
      const hwSpec = [
        { cls: "Grade 5", title: "Fractions worksheet — exercise 4.2", teacher: "Ms. Ayesha Malik", due: 3 },
        { cls: "Grade 5", title: "Essay: My favourite season", teacher: "Mr. Bilal Hussain", due: 5 },
        { cls: "Grade 4", title: "Science — draw the water cycle", teacher: "Ms. Ayesha Malik", due: 2 },
        { cls: "Grade 3", title: "Urdu comprehension — page 41", teacher: "Ms. Sana Tariq", due: 4 },
        { cls: "Grade 2", title: "Math tables 2–5 practice", teacher: "Ms. Ayesha Malik", due: 2 },
        { cls: "Grade 1", title: "English handwriting — 3 pages", teacher: "Mr. Bilal Hussain", due: 6 },
      ];
      let hwChanged = false;
      hwSpec.forEach((hw, hi) => {
        const id = `hw_demo_${hi + 1}`;
        if (assignments.some((a: any) => a?.id === id)) return;
        const dueDate = new Date(Date.now() + hw.due * 86400_000).toISOString().slice(0, 10);
        assignments.push({
          id, class: hw.cls, title: hw.title, teacher: hw.teacher, dueDate,
          description: "Complete in your notebook and submit to the subject teacher.",
          createdAt: new Date().toISOString(),
        });
        hwChanged = true;
      });
      if (hwChanged) moduleData["assignments"] = assignments;

      saveJSON(db, K.moduleData, moduleData);
    }

    // ── 5. Fee receipts — last 2 months for paid students ──
    const fees = loadJSON(db, K.feeCollections, []);
    if (Array.isArray(fees)) {
      let feesChanged = false;
      const thisMonth = today.slice(0, 7);
      const lastMonthDate = (() => {
        const d = new Date(); d.setMonth(d.getMonth() - 1);
        return d.toISOString().slice(0, 10);
      })();
      DEMO_STUDENTS.forEach((s, si) => {
        // Receipt for LAST month for everyone (all students were paid before)
        const idPrev = `fee_demo_${si + 1}_prev`;
        if (!fees.some((f: any) => f?.id === idPrev)) {
          fees.push({
            id: idPrev,
            receiptNo: `R-${lastMonthDate.slice(0, 7).replace("-", "")}-${100 + si}`,
            studentId: s.id, studentName: s.name, class: s.cls,
            date: lastMonthDate, amount: s.monthlyFee, mode: "Cash",
            tuition: s.monthlyFee, feeType: "Tuition Fee",
          });
          feesChanged = true;
        }
        // Receipt for THIS month only for students flagged as paid
        if (s.feePaidThisMonth) {
          const idNow = `fee_demo_${si + 1}_now`;
          if (!fees.some((f: any) => f?.id === idNow)) {
            fees.push({
              id: idNow,
              receiptNo: `R-${thisMonth.replace("-", "")}-${100 + si}`,
              studentId: s.id, studentName: s.name, class: s.cls,
              date: today, amount: s.monthlyFee, mode: si % 2 === 0 ? "Cash" : "Bank Transfer",
              tuition: s.monthlyFee, feeType: "Tuition Fee",
            });
            feesChanged = true;
          }
        }
      });
      if (feesChanged) saveJSON(db, K.feeCollections, fees);
    }

    // ── 6. Notices (one per audience) ──
    const insNotice = db.prepare(`
      INSERT OR IGNORE INTO notices (id, tenant_id, title, body, audience, created_by, created_at)
      VALUES (?, 't_default', ?, ?, ?, 'Demo seed', datetime('now'))
    `);
    for (const n of DEMO_NOTICE_ROWS) insNotice.run(n.id, n.title, n.body, n.audience);

    // ── 7. Website content for the demo school's public site ──
    const existingWebsite = loadJSON(db, K.website, null);
    if (!existingWebsite || typeof existingWebsite !== "object") {
      saveJSON(db, K.website, DEMO_WEBSITE);
    }

    // ── 8. Link the starter portal accounts to real records ──
    const linkUser = db.prepare(
      `UPDATE users SET linked_id = ?, linked_ids = ?
       WHERE id = ? AND tenant_id = 't_default'
         AND (linked_id IS NULL OR linked_id = '')`
    );
    linkUser.run("tch_demo_01", null, "u_demo_teacher");
    linkUser.run("s_demo_01", null, "u_demo_student");
    // Parent gets two children: Ayaan (Grade 5-A) + Zoya (Grade 3-A), siblings
    linkUser.run("s_demo_01", JSON.stringify(["s_demo_01", "s_demo_03"]), "u_demo_parent");

    // Any additional teacher/student/parent accounts created in the demo
    // school (e.g. via the Super Admin) get linked to the remaining
    // demo records so their panels are not empty either.
    try {
      const extraTeacherIds = DEMO_TEACHERS.slice(1).map(t => t.id);
      const extraStudentIds = DEMO_STUDENTS.map(s => s.id);
      const unlinkedTeachers = db.prepare(
        `SELECT id FROM users WHERE tenant_id = 't_default' AND role = 'teacher'
         AND (linked_id IS NULL OR linked_id = '') ORDER BY created_at`
      ).all() as any[];
      unlinkedTeachers.forEach((u, i) => {
        const tid = extraTeacherIds[i % extraTeacherIds.length];
        db.prepare(`UPDATE users SET linked_id = ? WHERE id = ?`).run(tid, u.id);
      });
      const unlinkedStudents = db.prepare(
        `SELECT id FROM users WHERE tenant_id = 't_default' AND role = 'student'
         AND (linked_id IS NULL OR linked_id = '') ORDER BY created_at`
      ).all() as any[];
      unlinkedStudents.forEach((u, i) => {
        const sid = extraStudentIds[(i + 1) % extraStudentIds.length];
        db.prepare(`UPDATE users SET linked_id = ? WHERE id = ?`).run(sid, u.id);
      });
      const unlinkedParents = db.prepare(
        `SELECT id FROM users WHERE tenant_id = 't_default' AND role = 'parent'
         AND (linked_id IS NULL OR linked_id = '') ORDER BY created_at`
      ).all() as any[];
      unlinkedParents.forEach((u, i) => {
        const c1 = extraStudentIds[(i * 2 + 1) % extraStudentIds.length];
        const c2 = extraStudentIds[(i * 2 + 2) % extraStudentIds.length];
        db.prepare(`UPDATE users SET linked_id = ?, linked_ids = ? WHERE id = ?`)
          .run(c1, JSON.stringify([c1, c2]), u.id);
      });
    } catch (e) {
      console.error("[demo-seed] extra account linking failed:", e);
    }
  } catch (e) {
    console.error("[demo-seed] seed failed:", e);
  }
}
