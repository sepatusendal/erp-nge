const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "nufa_erp.db"));

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

function migrateSchema() {
  // Tambah kolom origin_school ke database lama yang sudah ada (sebelum field ini ditambahkan)
  const cols = db
    .prepare(`PRAGMA table_info(students)`)
    .all()
    .map((c) => c.name);
  if (!cols.includes("origin_school")) {
    db.exec(`ALTER TABLE students ADD COLUMN origin_school TEXT`);
  }

  // Migrasi: tabel users lama masih punya CHECK(role IN ('admin')).
  // SQLite tidak bisa ALTER CHECK constraint langsung, jadi rebuild tabel
  // kalau definisi lama masih ditemukan (deteksi via sql di sqlite_master).
  const usersTableDef = db
    .prepare(
      `SELECT sql FROM sqlite_master WHERE type='table' AND name='users'`,
    )
    .get();
  if (usersTableDef && /CHECK\(role IN \('admin'\)\)/.test(usersTableDef.sql)) {
    db.exec(`
      CREATE TABLE users_new (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT,
        role TEXT DEFAULT 'admin' CHECK(role IN ('admin','staff','finance')),
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (id, username, password_hash, full_name, role, created_at, updated_at)
        SELECT id, username, password_hash, full_name, role, created_at, updated_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    console.log(
      "🔧 Migrasi schema users: role sekarang mendukung admin/staff/finance",
    );
  }
}

function initDB() {
  db.exec(`
    -- STUDENTS
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      birth_date TEXT,
      address TEXT,
      emergency_contact TEXT,
      emergency_phone TEXT,
      origin_school TEXT,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','inactive','graduated','suspended')),
      joined_date TEXT DEFAULT (date('now')),
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- PROGRAMS
    CREATE TABLE IF NOT EXISTS programs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('immersion','ecamp','ecourse','development','other')),
      description TEXT,
      duration_days INTEGER,
      price REAL DEFAULT 0,
      capacity INTEGER DEFAULT 30,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','inactive','draft')),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- CLASSES / BATCHES
    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      program_id TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
      batch_name TEXT NOT NULL,
      start_date TEXT,
      end_date TEXT,
      location TEXT,
      instructor TEXT,
      max_students INTEGER DEFAULT 30,
      status TEXT DEFAULT 'upcoming' CHECK(status IN ('upcoming','ongoing','completed','cancelled')),
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- ENROLLMENTS
    CREATE TABLE IF NOT EXISTS enrollments (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      enrollment_date TEXT DEFAULT (date('now')),
      status TEXT DEFAULT 'enrolled' CHECK(status IN ('enrolled','completed','dropped','waitlist')),
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(student_id, class_id)
    );

    -- INVOICES
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      invoice_number TEXT UNIQUE NOT NULL,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      enrollment_id TEXT REFERENCES enrollments(id),
      amount REAL NOT NULL,
      discount REAL DEFAULT 0,
      total REAL NOT NULL,
      status TEXT DEFAULT 'unpaid' CHECK(status IN ('unpaid','partial','paid','cancelled','refunded')),
      due_date TEXT,
      paid_date TEXT,
      payment_method TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- PAYMENTS
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_date TEXT DEFAULT (date('now')),
      method TEXT CHECK(method IN ('cash','transfer','qris','cc','other')),
      reference TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- HR - STAFF
    CREATE TABLE IF NOT EXISTS staff (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      position TEXT NOT NULL,
      department TEXT CHECK(department IN ('academic','finance','marketing','operations','it','management','other')),
      join_date TEXT DEFAULT (date('now')),
      salary REAL DEFAULT 0,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','inactive','resigned','terminated')),
      address TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- ATTENDANCE
    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
      session_date TEXT NOT NULL,
      session_name TEXT,
      status TEXT DEFAULT 'present' CHECK(status IN ('present','absent','late','excused')),
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- USERS (auth)
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT,
      role TEXT DEFAULT 'admin' CHECK(role IN ('admin','staff','finance')),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- APP SETTINGS (key-value)
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  migrateSchema();

  // Seed demo data
  const studentCount = db.prepare("SELECT COUNT(*) as c FROM students").get();
  if (studentCount.c === 0) {
    seedDemoData();
  }

  // Seed default admin user + settings (idempotent)
  seedAdminUser();
  seedDefaultSettings();

  console.log("✅ Database initialized successfully");
}

function seedAdminUser() {
  const bcrypt = require("bcryptjs");
  const { v4: uuidv4 } = require("uuid");

  const existing = db.prepare("SELECT COUNT(*) as c FROM users").get();
  if (existing.c > 0) return;

  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD || "admin123";
  const fullName = process.env.ADMIN_FULLNAME || "IT Head";

  const insertUser = db.prepare(
    `INSERT INTO users (id, username, password_hash, full_name, role) VALUES (?,?,?,?,?)`,
  );

  const hash = bcrypt.hashSync(password, 10);
  insertUser.run(uuidv4(), username, hash, fullName, "admin");

  console.log(`👤 Default admin user created — username: "${username}"`);
  if (!process.env.ADMIN_PASSWORD) {
    console.log(
      `⚠️  Password default masih "admin123". Set ADMIN_PASSWORD di .env untuk produksi, atau ganti lewat menu Settings setelah login.`,
    );
  }

  // Seed contoh user staff & finance (demo) — password sama "staff123"/"finance123",
  // supaya role baru bisa langsung dicoba tanpa harus bikin manual dulu.
  insertUser.run(
    uuidv4(),
    "staff",
    bcrypt.hashSync("staff123", 10),
    "Contoh Staff",
    "staff",
  );
  insertUser.run(
    uuidv4(),
    "finance",
    bcrypt.hashSync("finance123", 10),
    "Contoh Finance",
    "finance",
  );
  console.log(
    `👤 Demo user staff/finance dibuat — username "staff"/"finance", password "staff123"/"finance123"`,
  );
}

function seedDefaultSettings() {
  const defaults = {
    org_name: "Nufa Global Education",
    org_tagline:
      "Lembaga pendidikan berbasis pengalaman untuk pelajar dan profesional",
    invoice_prefix: "INV",
    invoice_footer_note:
      "Terima kasih telah bergabung dengan program Nufa Global Education.",
    currency: "IDR",
  };
  const insert = db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)`,
  );
  for (const [k, v] of Object.entries(defaults)) {
    insert.run(k, v);
  }
}

function seedDemoData() {
  const { v4: uuidv4 } = require("uuid");

  // Programs
  const programs = [
    {
      id: uuidv4(),
      name: "English Immersion Camp",
      type: "immersion",
      description: "Program intensif bahasa Inggris berbasis pengalaman nyata",
      duration_days: 14,
      price: 3500000,
      capacity: 25,
      status: "active",
    },
    {
      id: uuidv4(),
      name: "Study Skills eCamp",
      type: "ecamp",
      description: "Camp online untuk meningkatkan kemampuan belajar mandiri",
      duration_days: 7,
      price: 1500000,
      capacity: 50,
      status: "active",
    },
    {
      id: uuidv4(),
      name: "IELTS Preparation eCourse",
      type: "ecourse",
      description: "Kursus online persiapan IELTS 7.0+",
      duration_days: 60,
      price: 2000000,
      capacity: 100,
      status: "active",
    },
    {
      id: uuidv4(),
      name: "Leadership Development",
      type: "development",
      description: "Program pengembangan kepemimpinan untuk profesional muda",
      duration_days: 30,
      price: 4500000,
      capacity: 20,
      status: "active",
    },
  ];

  const insertProgram = db.prepare(
    `INSERT INTO programs (id,name,type,description,duration_days,price,capacity,status) VALUES (?,?,?,?,?,?,?,?)`,
  );
  for (const p of programs) {
    insertProgram.run(
      p.id,
      p.name,
      p.type,
      p.description,
      p.duration_days,
      p.price,
      p.capacity,
      p.status,
    );
  }

  // Classes
  const classes = [
    {
      id: uuidv4(),
      program_id: programs[0].id,
      batch_name: "Batch Januari 2025",
      start_date: "2025-01-10",
      end_date: "2025-01-24",
      location: "Bandung",
      instructor: "Ms. Sarah",
      max_students: 25,
      status: "completed",
    },
    {
      id: uuidv4(),
      program_id: programs[0].id,
      batch_name: "Batch Maret 2025",
      start_date: "2025-03-15",
      end_date: "2025-03-29",
      location: "Yogyakarta",
      instructor: "Mr. David",
      max_students: 25,
      status: "ongoing",
    },
    {
      id: uuidv4(),
      program_id: programs[2].id,
      batch_name: "Batch Online Feb 2025",
      start_date: "2025-02-01",
      end_date: "2025-04-02",
      location: "Online",
      instructor: "Ms. Rini",
      max_students: 100,
      status: "ongoing",
    },
  ];

  const insertClass = db.prepare(
    `INSERT INTO classes (id,program_id,batch_name,start_date,end_date,location,instructor,max_students,status) VALUES (?,?,?,?,?,?,?,?,?)`,
  );
  for (const c of classes) {
    insertClass.run(
      c.id,
      c.program_id,
      c.batch_name,
      c.start_date,
      c.end_date,
      c.location,
      c.instructor,
      c.max_students,
      c.status,
    );
  }

  // Students
  const students = [
    {
      id: uuidv4(),
      full_name: "Andi Pratama",
      email: "andi@email.com",
      phone: "081234567890",
      birth_date: "2000-05-15",
      origin_school: "Universitas Indonesia",
      status: "active",
    },
    {
      id: uuidv4(),
      full_name: "Sari Dewi",
      email: "sari@email.com",
      phone: "082345678901",
      birth_date: "1999-08-22",
      origin_school: "Institut Teknologi Bandung",
      status: "active",
    },
    {
      id: uuidv4(),
      full_name: "Budi Santoso",
      email: "budi@email.com",
      phone: "083456789012",
      birth_date: "2001-02-10",
      origin_school: "SMA Negeri 3 Bandung",
      status: "active",
    },
    {
      id: uuidv4(),
      full_name: "Rina Marlina",
      email: "rina@email.com",
      phone: "084567890123",
      birth_date: "1998-11-30",
      origin_school: "Universitas Gadjah Mada",
      status: "active",
    },
    {
      id: uuidv4(),
      full_name: "Deni Kurniawan",
      email: "deni@email.com",
      phone: "085678901234",
      birth_date: "2002-07-05",
      origin_school: "SMA Negeri 1 Yogyakarta",
      status: "active",
    },
  ];

  const insertStudent = db.prepare(
    `INSERT INTO students (id,full_name,email,phone,birth_date,origin_school,status) VALUES (?,?,?,?,?,?,?)`,
  );
  for (const s of students) {
    insertStudent.run(
      s.id,
      s.full_name,
      s.email,
      s.phone,
      s.birth_date,
      s.origin_school,
      s.status,
    );
  }

  // Enrollments + Invoices
  const insertEnrollment = db.prepare(
    `INSERT INTO enrollments (id,student_id,class_id,status) VALUES (?,?,?,?)`,
  );
  const insertInvoice = db.prepare(
    `INSERT INTO invoices (id,invoice_number,student_id,enrollment_id,amount,discount,total,status,due_date) VALUES (?,?,?,?,?,?,?,?,?)`,
  );

  const enrollPairs = [
    [students[0].id, classes[0].id],
    [students[1].id, classes[0].id],
    [students[2].id, classes[1].id],
    [students[3].id, classes[1].id],
    [students[0].id, classes[2].id],
    [students[4].id, classes[2].id],
  ];

  let invNum = 1;
  for (const [sid, cid] of enrollPairs) {
    const eid = uuidv4();
    const program = programs.find((p) =>
      classes.find((c) => c.id === cid && c.program_id === p.id),
    );
    const amount = program ? program.price : 1500000;
    const iid = uuidv4();
    insertEnrollment.run(eid, sid, cid, "enrolled");
    insertInvoice.run(
      iid,
      `INV-2025-${String(invNum++).padStart(4, "0")}`,
      sid,
      eid,
      amount,
      0,
      amount,
      invNum % 3 === 0 ? "paid" : "unpaid",
      "2025-02-28",
    );
  }

  // Staff
  const staff = [
    {
      id: uuidv4(),
      full_name: "Rizky Fauzan",
      email: "rizky@nufa.id",
      phone: "081111111111",
      position: "IT Head",
      department: "it",
      salary: 8000000,
      status: "active",
    },
    {
      id: uuidv4(),
      full_name: "Maya Sari",
      email: "maya@nufa.id",
      phone: "082222222222",
      position: "Academic Coordinator",
      department: "academic",
      salary: 7000000,
      status: "active",
    },
    {
      id: uuidv4(),
      full_name: "Hendra Wijaya",
      email: "hendra@nufa.id",
      phone: "083333333333",
      position: "Finance Manager",
      department: "finance",
      salary: 9000000,
      status: "active",
    },
  ];

  const insertStaff = db.prepare(
    `INSERT INTO staff (id,full_name,email,phone,position,department,salary,status) VALUES (?,?,?,?,?,?,?,?)`,
  );
  for (const s of staff) {
    insertStaff.run(
      s.id,
      s.full_name,
      s.email,
      s.phone,
      s.position,
      s.department,
      s.salary,
      s.status,
    );
  }

  console.log("🌱 Demo data seeded successfully");
}

initDB();

module.exports = db;
