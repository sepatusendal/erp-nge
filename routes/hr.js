const express = require("express");
const router = express.Router();
const db = require("../database");
const { v4: uuidv4 } = require("uuid");

// GET staff summary — MUST be before /:id
router.get("/summary", (req, res) => {
  try {
    const total = db
      .prepare(`SELECT COUNT(*) as c FROM staff WHERE status='active'`)
      .get();
    const byDept = db
      .prepare(
        `SELECT department, COUNT(*) as count FROM staff WHERE status='active' GROUP BY department`,
      )
      .all();
    const totalSalary = db
      .prepare(
        `SELECT COALESCE(SUM(salary),0) as total FROM staff WHERE status='active'`,
      )
      .get();
    res.json({
      success: true,
      data: {
        totalActive: total.c,
        byDepartment: byDept,
        totalMonthlySalary: totalSalary.total,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET all staff
router.get("/", (req, res) => {
  try {
    const { search, department, status } = req.query;
    let query = `SELECT * FROM staff WHERE 1=1`;
    const params = [];
    if (search) {
      query += ` AND (full_name LIKE ? OR email LIKE ? OR position LIKE ?)`;
      const q = `%${search}%`;
      params.push(q, q, q);
    }
    if (department) {
      query += ` AND department = ?`;
      params.push(department);
    }
    if (status) {
      query += ` AND status = ?`;
      params.push(status);
    }
    query += ` ORDER BY created_at DESC`;
    res.json({ success: true, data: db.prepare(query).all(...params) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET single staff
router.get("/:id", (req, res) => {
  try {
    const staff = db
      .prepare(`SELECT * FROM staff WHERE id = ?`)
      .get(req.params.id);
    if (!staff)
      return res.status(404).json({ success: false, error: "Staff not found" });
    res.json({ success: true, data: staff });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST create staff
router.post("/", (req, res) => {
  try {
    const {
      full_name,
      email,
      phone,
      position,
      department,
      join_date,
      salary,
      address,
      notes,
    } = req.body;
    if (!full_name || !email || !position)
      return res
        .status(400)
        .json({ success: false, error: "Nama, email, dan posisi wajib diisi" });
    const id = uuidv4();
    db.prepare(
      `INSERT INTO staff (id,full_name,email,phone,position,department,join_date,salary,address,notes) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      full_name,
      email,
      phone || null,
      position,
      department || "other",
      join_date || new Date().toISOString().split("T")[0],
      salary || 0,
      address || null,
      notes || null,
    );
    res.status(201).json({
      success: true,
      data: db.prepare(`SELECT * FROM staff WHERE id = ?`).get(id),
    });
  } catch (err) {
    if (err.message.includes("UNIQUE"))
      return res
        .status(400)
        .json({ success: false, error: "Email sudah terdaftar" });
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update staff
router.put("/:id", (req, res) => {
  try {
    const {
      full_name,
      email,
      phone,
      position,
      department,
      join_date,
      salary,
      status,
      address,
      notes,
    } = req.body;
    db.prepare(
      `UPDATE staff SET full_name=?,email=?,phone=?,position=?,department=?,join_date=?,salary=?,status=?,address=?,notes=?,updated_at=datetime('now') WHERE id=?`,
    ).run(
      full_name,
      email,
      phone || null,
      position,
      department || "other",
      join_date || null,
      salary || 0,
      status || "active",
      address || null,
      notes || null,
      req.params.id,
    );
    res.json({
      success: true,
      data: db.prepare(`SELECT * FROM staff WHERE id = ?`).get(req.params.id),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE staff
router.delete("/:id", (req, res) => {
  try {
    db.prepare(`DELETE FROM staff WHERE id = ?`).run(req.params.id);
    res.json({ success: true, message: "Staff deleted" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
