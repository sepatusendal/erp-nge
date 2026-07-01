const express = require("express");
const router = express.Router();
const db = require("../database");
const { v4: uuidv4 } = require("uuid");

const PROGRAM_TYPES = ["immersion", "ecamp", "ecourse", "development", "other"];
const PROGRAM_STATUSES = ["active", "inactive", "draft"];
const CLASS_STATUSES = ["upcoming", "ongoing", "completed", "cancelled"];

// ============ PROGRAMS ============

// GET semua program (dengan filter search/type/status + ringkasan jumlah kelas & peserta)
router.get("/", (req, res) => {
  try {
    const { search, type, status } = req.query;
    let query = `
      SELECT p.*, COUNT(DISTINCT c.id) as total_classes, COUNT(DISTINCT e.id) as total_enrollments
      FROM programs p
      LEFT JOIN classes c ON p.id = c.program_id
      LEFT JOIN enrollments e ON c.id = e.class_id
      WHERE 1=1
    `;
    const params = [];
    if (search) {
      query += ` AND p.name LIKE ?`;
      params.push(`%${search}%`);
    }
    if (type) {
      query += ` AND p.type = ?`;
      params.push(type);
    }
    if (status) {
      query += ` AND p.status = ?`;
      params.push(status);
    }
    query += ` GROUP BY p.id ORDER BY p.created_at DESC`;
    const programs = db.prepare(query).all(...params);
    res.json({ success: true, data: programs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET semua kelas/batch (lintas program) — harus didefinisikan SEBELUM /:id
router.get("/classes/all", (req, res) => {
  try {
    const { status } = req.query;
    let query = `
      SELECT c.*, p.name as program_name, p.type as program_type, p.price as program_price,
             COUNT(e.id) as enrolled_count
      FROM classes c
      JOIN programs p ON c.program_id = p.id
      LEFT JOIN enrollments e ON c.id = e.class_id
      WHERE 1=1
    `;
    const params = [];
    if (status) {
      query += ` AND c.status = ?`;
      params.push(status);
    }
    query += ` GROUP BY c.id ORDER BY c.start_date DESC`;
    const classes = db.prepare(query).all(...params);
    res.json({ success: true, data: classes });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET detail satu kelas + daftar peserta (enrollments) — sebelum /:id
router.get("/classes/:classId/enrollments", (req, res) => {
  try {
    const cls = db
      .prepare(`SELECT * FROM classes WHERE id = ?`)
      .get(req.params.classId);
    if (!cls)
      return res
        .status(404)
        .json({ success: false, error: "Kelas tidak ditemukan" });
    const enrollments = db
      .prepare(
        `SELECT e.*, s.full_name as student_name, s.email as student_email
         FROM enrollments e
         JOIN students s ON e.student_id = s.id
         WHERE e.class_id = ?
         ORDER BY e.created_at ASC`,
      )
      .all(req.params.classId);
    res.json({ success: true, data: enrollments });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST daftarkan peserta baru ke kelas (opsional langsung buat invoice)
router.post("/classes/:classId/enrollments", (req, res) => {
  try {
    const cls = db
      .prepare(`SELECT * FROM classes WHERE id = ?`)
      .get(req.params.classId);
    if (!cls)
      return res
        .status(404)
        .json({ success: false, error: "Kelas tidak ditemukan" });

    const {
      student_id,
      notes,
      create_invoice,
      invoice_amount,
      invoice_discount,
      invoice_due_date,
    } = req.body;
    if (!student_id)
      return res
        .status(400)
        .json({ success: false, error: "Peserta wajib dipilih" });

    const student = db
      .prepare(`SELECT * FROM students WHERE id = ?`)
      .get(student_id);
    if (!student)
      return res
        .status(404)
        .json({ success: false, error: "Peserta tidak ditemukan" });

    const existing = db
      .prepare(
        `SELECT id FROM enrollments WHERE student_id = ? AND class_id = ?`,
      )
      .get(student_id, req.params.classId);
    if (existing)
      return res.status(400).json({
        success: false,
        error: "Peserta ini sudah terdaftar di kelas ini",
      });

    const id = uuidv4();
    db.prepare(
      `INSERT INTO enrollments (id, student_id, class_id, notes) VALUES (?,?,?,?)`,
    ).run(id, student_id, req.params.classId, notes || null);

    const enrollment = db
      .prepare(`SELECT * FROM enrollments WHERE id = ?`)
      .get(id);

    let invoice = null;
    if (create_invoice) {
      const amount = parseFloat(invoice_amount) || 0;
      if (amount > 0) {
        const discount = parseFloat(invoice_discount) || 0;
        const total = amount - discount;
        const invoiceId = uuidv4();
        const prefixRow = db
          .prepare(`SELECT value FROM app_settings WHERE key='invoice_prefix'`)
          .get();
        const invPrefix = prefixRow?.value || "INV";
        const lastInv = db
          .prepare(
            `SELECT invoice_number FROM invoices ORDER BY created_at DESC LIMIT 1`,
          )
          .get();
        let nextNum = 1;
        if (lastInv) {
          const lastNum = parseInt(lastInv.invoice_number.split("-").pop()) || 0;
          nextNum = lastNum + 1;
        }
        const invoice_number = `${invPrefix}-${new Date().getFullYear()}-${String(nextNum).padStart(4, "0")}`;
        db.prepare(
          `INSERT INTO invoices (id,invoice_number,student_id,enrollment_id,amount,discount,total,due_date) VALUES (?,?,?,?,?,?,?,?)`,
        ).run(
          invoiceId,
          invoice_number,
          student_id,
          id,
          amount,
          discount,
          total,
          invoice_due_date || null,
        );
        invoice = db
          .prepare(`SELECT * FROM invoices WHERE id = ?`)
          .get(invoiceId);
      }
    }

    res.status(201).json({ success: true, data: { ...enrollment, invoice } });
  } catch (err) {
    if (err.message.includes("UNIQUE"))
      return res.status(400).json({
        success: false,
        error: "Peserta ini sudah terdaftar di kelas ini",
      });
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST daftarkan banyak peserta sekaligus ke kelas (bulk enrollment)
router.post("/classes/:classId/bulk-enrollments", (req, res) => {
  try {
    const cls = db
      .prepare(`SELECT * FROM classes WHERE id = ?`)
      .get(req.params.classId);
    if (!cls)
      return res
        .status(404)
        .json({ success: false, error: "Kelas tidak ditemukan" });

    const { student_ids, notes, create_invoice, invoice_amount, invoice_discount, invoice_due_date } = req.body;

    if (!student_ids || !Array.isArray(student_ids) || student_ids.length === 0)
      return res.status(400).json({ success: false, error: "Pilih minimal satu peserta" });

    // Ambil prefix invoice sekali di luar (read-only, tidak berubah)
    let invPrefix = "INV";
    if (create_invoice) {
      const prefixRow = db.prepare(`SELECT value FROM app_settings WHERE key='invoice_prefix'`).get();
      invPrefix = prefixRow?.value || "INV";
    }

    const results = { enrolled: [], skipped: [], errors: [] };

    const stmtGetStudent   = db.prepare(`SELECT id, full_name FROM students WHERE id = ?`);
    const stmtCheckEnroll  = db.prepare(`SELECT id FROM enrollments WHERE student_id = ? AND class_id = ?`);
    const stmtInsertEnroll = db.prepare(`INSERT INTO enrollments (id, student_id, class_id, notes) VALUES (?,?,?,?)`);
    // Ambil nomor invoice terbaru di DALAM transaction agar selalu akurat
    const stmtLastInvNum   = db.prepare(`SELECT invoice_number FROM invoices ORDER BY rowid DESC LIMIT 1`);
    const stmtInsertInvoice = db.prepare(
      `INSERT INTO invoices (id,invoice_number,student_id,enrollment_id,amount,discount,total,due_date) VALUES (?,?,?,?,?,?,?,?)`
    );

    // Gunakan transaction agar lebih cepat dan atomic
    const bulkInsert = db.transaction((ids) => {
      for (const student_id of ids) {
        const student = stmtGetStudent.get(student_id);
        if (!student) {
          results.errors.push({ student_id, reason: "Peserta tidak ditemukan" });
          continue;
        }

        const existing = stmtCheckEnroll.get(student_id, req.params.classId);
        if (existing) {
          results.skipped.push({ student_id, name: student.full_name, reason: "Sudah terdaftar" });
          continue;
        }

        const enrollId = uuidv4();
        stmtInsertEnroll.run(enrollId, student_id, req.params.classId, notes || null);

        let invoiceNumber = null;
        if (create_invoice) {
          const amount = parseFloat(invoice_amount) || 0;
          if (amount > 0) {
            const discount = parseFloat(invoice_discount) || 0;
            const total = amount - discount;
            const invoiceId = uuidv4();
            // Hitung nextNum di dalam loop — selalu baca rowid terbaru yang sudah ter-insert
            const lastInv = stmtLastInvNum.get();
            const lastNum = lastInv ? (parseInt(lastInv.invoice_number.split("-").pop()) || 0) : 0;
            const nextNum = lastNum + 1;
            invoiceNumber = `${invPrefix}-${new Date().getFullYear()}-${String(nextNum).padStart(4, "0")}`;
            stmtInsertInvoice.run(
              invoiceId, invoiceNumber, student_id, enrollId,
              amount, discount, total, invoice_due_date || null
            );
          }
        }

        results.enrolled.push({ student_id, name: student.full_name, enrollment_id: enrollId, invoice_number: invoiceNumber });
      }
    });

    bulkInsert(student_ids);

    res.status(201).json({
      success: true,
      data: {
        enrolled_count: results.enrolled.length,
        skipped_count: results.skipped.length,
        error_count: results.errors.length,
        enrolled: results.enrolled,
        skipped: results.skipped,
        errors: results.errors,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST buat invoice massal untuk semua peserta di sebuah kelas
router.post("/classes/:classId/bulk-invoice", (req, res) => {
  try {
    const cls = db
      .prepare(`SELECT * FROM classes WHERE id = ?`)
      .get(req.params.classId);
    if (!cls)
      return res
        .status(404)
        .json({ success: false, error: "Kelas tidak ditemukan" });

    const { amount, discount, due_date, notes, skip_existing } = req.body;
    const amt = parseFloat(amount);
    if (!amt)
      return res
        .status(400)
        .json({ success: false, error: "Jumlah invoice wajib diisi" });
    const disc = parseFloat(discount) || 0;
    const total = amt - disc;

    const enrollments = db
      .prepare(`SELECT * FROM enrollments WHERE class_id = ?`)
      .all(req.params.classId);

    const prefixRow = db
      .prepare(`SELECT value FROM app_settings WHERE key='invoice_prefix'`)
      .get();
    const invPrefix = prefixRow?.value || "INV";
    const lastInv = db
      .prepare(
        `SELECT invoice_number FROM invoices ORDER BY created_at DESC LIMIT 1`,
      )
      .get();
    let nextNum = 1;
    if (lastInv) {
      const lastNum = parseInt(lastInv.invoice_number.split("-").pop()) || 0;
      nextNum = lastNum + 1;
    }

    let created = 0;
    let skipped = 0;
    for (const enr of enrollments) {
      if (skip_existing) {
        const existingInv = db
          .prepare(`SELECT id FROM invoices WHERE enrollment_id = ?`)
          .get(enr.id);
        if (existingInv) {
          skipped++;
          continue;
        }
      }
      const invoiceId = uuidv4();
      const invoice_number = `${invPrefix}-${new Date().getFullYear()}-${String(nextNum).padStart(4, "0")}`;
      nextNum++;
      db.prepare(
        `INSERT INTO invoices (id,invoice_number,student_id,enrollment_id,amount,discount,total,due_date,notes) VALUES (?,?,?,?,?,?,?,?,?)`,
      ).run(
        invoiceId,
        invoice_number,
        enr.student_id,
        enr.id,
        amt,
        disc,
        total,
        due_date || null,
        notes || null,
      );
      created++;
    }

    res.status(201).json({ success: true, data: { created, skipped } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH ubah status kelas dengan cepat — sebelum /:id agar tidak ditangkap rute lain
router.patch("/classes/:classId/status", (req, res) => {
  try {
    const { status } = req.body;
    if (!CLASS_STATUSES.includes(status))
      return res
        .status(400)
        .json({ success: false, error: "Status tidak valid" });
    const cls = db
      .prepare(`SELECT * FROM classes WHERE id = ?`)
      .get(req.params.classId);
    if (!cls)
      return res
        .status(404)
        .json({ success: false, error: "Kelas tidak ditemukan" });
    db.prepare(
      `UPDATE classes SET status=?, updated_at=datetime('now') WHERE id=?`,
    ).run(status, req.params.classId);
    res.json({
      success: true,
      data: db.prepare(`SELECT * FROM classes WHERE id = ?`).get(req.params.classId),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update kelas
router.put("/classes/:classId", (req, res) => {
  try {
    const cls = db
      .prepare(`SELECT * FROM classes WHERE id = ?`)
      .get(req.params.classId);
    if (!cls)
      return res
        .status(404)
        .json({ success: false, error: "Kelas tidak ditemukan" });

    const {
      batch_name,
      instructor,
      location,
      start_date,
      end_date,
      max_students,
      status,
      notes,
    } = req.body;
    if (!batch_name)
      return res
        .status(400)
        .json({ success: false, error: "Nama batch wajib diisi" });
    if (status && !CLASS_STATUSES.includes(status))
      return res
        .status(400)
        .json({ success: false, error: "Status tidak valid" });

    db.prepare(
      `UPDATE classes SET batch_name=?, instructor=?, location=?, start_date=?, end_date=?, max_students=?, status=?, notes=?, updated_at=datetime('now') WHERE id=?`,
    ).run(
      batch_name.trim(),
      (instructor || "").trim(),
      (location || "").trim(),
      start_date || null,
      end_date || null,
      parseInt(max_students) || 30,
      status || cls.status,
      (notes || "").trim(),
      req.params.classId,
    );
    res.json({
      success: true,
      data: db.prepare(`SELECT * FROM classes WHERE id = ?`).get(req.params.classId),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE kelas
router.delete("/classes/:classId", (req, res) => {
  try {
    const cls = db
      .prepare(`SELECT * FROM classes WHERE id = ?`)
      .get(req.params.classId);
    if (!cls)
      return res
        .status(404)
        .json({ success: false, error: "Kelas tidak ditemukan" });
    db.prepare(`DELETE FROM classes WHERE id = ?`).run(req.params.classId);
    res.json({ success: true, message: "Kelas berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE pendaftaran peserta (enrollment) — di-mount lewat /api/programs/enrollments/:id
router.delete("/enrollments/:enrollmentId", (req, res) => {
  try {
    const enr = db
      .prepare(`SELECT * FROM enrollments WHERE id = ?`)
      .get(req.params.enrollmentId);
    if (!enr)
      return res
        .status(404)
        .json({ success: false, error: "Pendaftaran tidak ditemukan" });
    db.prepare(`DELETE FROM enrollments WHERE id = ?`).run(
      req.params.enrollmentId,
    );
    res.json({ success: true, message: "Pendaftaran berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST tambah kelas baru ke sebuah program
router.post("/:id/classes", (req, res) => {
  try {
    const program = db
      .prepare(`SELECT * FROM programs WHERE id = ?`)
      .get(req.params.id);
    if (!program)
      return res
        .status(404)
        .json({ success: false, error: "Program tidak ditemukan" });

    const {
      batch_name,
      instructor,
      location,
      start_date,
      end_date,
      max_students,
      status,
      notes,
    } = req.body;
    if (!batch_name)
      return res
        .status(400)
        .json({ success: false, error: "Nama batch wajib diisi" });
    if (status && !CLASS_STATUSES.includes(status))
      return res
        .status(400)
        .json({ success: false, error: "Status tidak valid" });

    const id = uuidv4();
    db.prepare(
      `INSERT INTO classes (id,program_id,batch_name,start_date,end_date,location,instructor,max_students,status,notes) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      req.params.id,
      batch_name.trim(),
      start_date || null,
      end_date || null,
      (location || "").trim(),
      (instructor || "").trim(),
      parseInt(max_students) || program.capacity || 30,
      status || "upcoming",
      (notes || "").trim(),
    );
    res.status(201).json({
      success: true,
      data: db.prepare(`SELECT * FROM classes WHERE id = ?`).get(id),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET detail satu program + daftar kelasnya
router.get("/:id", (req, res) => {
  try {
    const program = db
      .prepare(`SELECT * FROM programs WHERE id = ?`)
      .get(req.params.id);
    if (!program)
      return res
        .status(404)
        .json({ success: false, error: "Program tidak ditemukan" });
    const classes = db
      .prepare(
        `SELECT c.*, COUNT(e.id) as enrolled_count
         FROM classes c
         LEFT JOIN enrollments e ON c.id = e.class_id
         WHERE c.program_id = ?
         GROUP BY c.id ORDER BY c.start_date DESC`,
      )
      .all(req.params.id);
    res.json({ success: true, data: { ...program, classes } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST buat program baru
router.post("/", (req, res) => {
  try {
    const { name, type, description, duration_days, price, capacity, status } =
      req.body;
    if (!name)
      return res
        .status(400)
        .json({ success: false, error: "Nama program wajib diisi" });
    if (!type || !PROGRAM_TYPES.includes(type))
      return res
        .status(400)
        .json({ success: false, error: "Tipe program tidak valid" });
    if (status && !PROGRAM_STATUSES.includes(status))
      return res
        .status(400)
        .json({ success: false, error: "Status tidak valid" });

    const id = uuidv4();
    db.prepare(
      `INSERT INTO programs (id,name,type,description,duration_days,price,capacity,status) VALUES (?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      name.trim(),
      type,
      (description || "").trim(),
      parseInt(duration_days) || null,
      parseFloat(price) || 0,
      parseInt(capacity) || 30,
      status || "active",
    );
    res.status(201).json({
      success: true,
      data: db.prepare(`SELECT * FROM programs WHERE id = ?`).get(id),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update program
router.put("/:id", (req, res) => {
  try {
    const program = db
      .prepare(`SELECT * FROM programs WHERE id = ?`)
      .get(req.params.id);
    if (!program)
      return res
        .status(404)
        .json({ success: false, error: "Program tidak ditemukan" });

    const { name, type, description, duration_days, price, capacity, status } =
      req.body;
    if (!name)
      return res
        .status(400)
        .json({ success: false, error: "Nama program wajib diisi" });
    if (type && !PROGRAM_TYPES.includes(type))
      return res
        .status(400)
        .json({ success: false, error: "Tipe program tidak valid" });
    if (status && !PROGRAM_STATUSES.includes(status))
      return res
        .status(400)
        .json({ success: false, error: "Status tidak valid" });

    db.prepare(
      `UPDATE programs SET name=?, type=?, description=?, duration_days=?, price=?, capacity=?, status=?, updated_at=datetime('now') WHERE id=?`,
    ).run(
      name.trim(),
      type || program.type,
      (description || "").trim(),
      parseInt(duration_days) || null,
      parseFloat(price) || 0,
      parseInt(capacity) || 30,
      status || program.status,
      req.params.id,
    );
    res.json({
      success: true,
      data: db.prepare(`SELECT * FROM programs WHERE id = ?`).get(req.params.id),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE program (kita cegah hapus kalau ada kelas yang sudah punya peserta)
router.delete("/:id", (req, res) => {
  try {
    const program = db
      .prepare(`SELECT * FROM programs WHERE id = ?`)
      .get(req.params.id);
    if (!program)
      return res
        .status(404)
        .json({ success: false, error: "Program tidak ditemukan" });

    const enrolledCount = db
      .prepare(
        `SELECT COUNT(*) as c FROM enrollments e
         JOIN classes c ON e.class_id = c.id
         WHERE c.program_id = ?`,
      )
      .get(req.params.id);
    if (enrolledCount.c > 0) {
      return res.status(400).json({
        success: false,
        error:
          "Tidak bisa menghapus program yang kelasnya sudah memiliki peserta",
      });
    }

    db.prepare(`DELETE FROM programs WHERE id = ?`).run(req.params.id);
    res.json({ success: true, message: "Program berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
