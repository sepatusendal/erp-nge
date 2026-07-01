const express = require("express");
const router = express.Router();
const db = require("../database");
const { v4: uuidv4 } = require("uuid");

// GET all students
router.get("/", (req, res) => {
  try {
    const { search, status } = req.query;
    let query = `SELECT s.*, 
      COUNT(DISTINCT e.id) as total_enrollments
      FROM students s
      LEFT JOIN enrollments e ON s.id = e.student_id
      WHERE 1=1`;
    const params = [];
    if (search) {
      query += ` AND (s.full_name LIKE ? OR s.email LIKE ? OR s.phone LIKE ?)`;
      const q = `%${search}%`;
      params.push(q, q, q);
    }
    if (status) {
      query += ` AND s.status = ?`;
      params.push(status);
    }
    query += ` GROUP BY s.id ORDER BY s.created_at DESC`;
    const students = db.prepare(query).all(...params);
    res.json({ success: true, data: students });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET single student
router.get("/:id", (req, res) => {
  try {
    const student = db
      .prepare(`SELECT * FROM students WHERE id = ?`)
      .get(req.params.id);
    if (!student)
      return res
        .status(404)
        .json({ success: false, error: "Student not found" });
    const enrollments = db
      .prepare(
        `
      SELECT e.*, c.batch_name, c.start_date, c.end_date, c.location, c.status as class_status,
             p.name as program_name, p.type as program_type
      FROM enrollments e
      JOIN classes c ON e.class_id = c.id
      JOIN programs p ON c.program_id = p.id
      WHERE e.student_id = ?
    `,
      )
      .all(req.params.id);
    const invoices = db
      .prepare(
        `SELECT * FROM invoices WHERE student_id = ? ORDER BY created_at DESC`,
      )
      .all(req.params.id);
    res.json({ success: true, data: { ...student, enrollments, invoices } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST create student
router.post("/", (req, res) => {
  try {
    const {
      full_name,
      email,
      phone,
      birth_date,
      address,
      emergency_contact,
      emergency_phone,
      origin_school,
      notes,
    } = req.body;
    if (!full_name || !email)
      return res
        .status(400)
        .json({ success: false, error: "Nama dan email wajib diisi" });
    const id = uuidv4();
    db.prepare(
      `INSERT INTO students (id,full_name,email,phone,birth_date,address,emergency_contact,emergency_phone,origin_school,notes) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      full_name,
      email,
      phone || null,
      birth_date || null,
      address || null,
      emergency_contact || null,
      emergency_phone || null,
      origin_school || null,
      notes || null,
    );
    const student = db.prepare(`SELECT * FROM students WHERE id = ?`).get(id);
    res.status(201).json({ success: true, data: student });
  } catch (err) {
    if (err.message.includes("UNIQUE"))
      return res
        .status(400)
        .json({ success: false, error: "Email sudah terdaftar" });
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST import students (bulk)
router.post("/import", (req, res) => {
  try {
    const { students } = req.body;
    if (!Array.isArray(students) || students.length === 0)
      return res
        .status(400)
        .json({ success: false, error: "Data peserta kosong" });

    const insertStmt = db.prepare(
      `INSERT OR IGNORE INTO students (id,full_name,email,phone,birth_date,address,origin_school,notes) VALUES (?,?,?,?,?,?,?,?)`,
    );
    const results = { success: 0, skipped: 0, errors: [] };

    const importMany = db.transaction((rows) => {
      for (const s of rows) {
        if (!s.full_name || !s.email) {
          results.errors.push(
            `Baris dilewati: full_name/email kosong (${s.email || "?"})`,
          );
          continue;
        }
        try {
          const r = insertStmt.run(
            uuidv4(),
            s.full_name.trim(),
            s.email.trim().toLowerCase(),
            s.phone || null,
            s.birth_date || null,
            s.address || null,
            s.origin_school || null,
            s.notes || null,
          );
          if (r.changes > 0) results.success++;
          else results.skipped++;
        } catch (e) {
          results.errors.push(`${s.email}: ${e.message}`);
        }
      }
    });
    importMany(students);
    res.json({ success: true, data: results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update student
router.put("/:id", (req, res) => {
  try {
    const {
      full_name,
      email,
      phone,
      birth_date,
      address,
      emergency_contact,
      emergency_phone,
      origin_school,
      status,
      notes,
    } = req.body;
    db.prepare(
      `UPDATE students SET full_name=?,email=?,phone=?,birth_date=?,address=?,emergency_contact=?,emergency_phone=?,origin_school=?,status=?,notes=?,updated_at=datetime('now') WHERE id=?`,
    ).run(
      full_name,
      email,
      phone || null,
      birth_date || null,
      address || null,
      emergency_contact || null,
      emergency_phone || null,
      origin_school || null,
      status || "active",
      notes || null,
      req.params.id,
    );
    const student = db
      .prepare(`SELECT * FROM students WHERE id = ?`)
      .get(req.params.id);
    res.json({ success: true, data: student });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE student (HANYA admin — staff bisa lihat/edit tapi tidak hapus)
router.delete("/:id", (req, res) => {
  try {
    if (req.userRole !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Hanya admin yang bisa menghapus data peserta",
      });
    }
    db.prepare(`DELETE FROM students WHERE id = ?`).run(req.params.id);
    res.json({ success: true, message: "Student deleted" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
