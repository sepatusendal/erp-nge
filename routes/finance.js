const express = require("express");
const router = express.Router();
const db = require("../database");
const { v4: uuidv4 } = require("uuid");

// Summary stats
router.get("/summary", (req, res) => {
  try {
    const totalRevenue = db
      .prepare(`SELECT COALESCE(SUM(amount),0) as total FROM payments`)
      .get();
    const unpaid = db
      .prepare(
        `SELECT COALESCE(SUM(total),0) as total FROM invoices WHERE status='unpaid'`,
      )
      .get();
    const partial = db
      .prepare(
        `SELECT COALESCE(SUM(total),0) as total FROM invoices WHERE status='partial'`,
      )
      .get();
    const totalInvoices = db
      .prepare(`SELECT COUNT(*) as c FROM invoices`)
      .get();
    const paidInvoices = db
      .prepare(`SELECT COUNT(*) as c FROM invoices WHERE status='paid'`)
      .get();
    const monthlyRevenue = db
      .prepare(
        `
      SELECT strftime('%Y-%m', payment_date) as month, SUM(amount) as total
      FROM payments GROUP BY month ORDER BY month DESC LIMIT 6
    `,
      )
      .all();
    res.json({
      success: true,
      data: {
        totalRevenue: totalRevenue.total,
        unpaid: unpaid.total,
        partial: partial.total,
        totalInvoices: totalInvoices.c,
        paidInvoices: paidInvoices.c,
        monthlyRevenue,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Laporan rekap keuangan per program & per batch/kelas
// Total tagihan (total invoice, exclude cancelled), total terbayar, sisa tagihan,
// dan persentase pelunasan — dikelompokkan per program, dengan breakdown per batch.
router.get("/report-by-program", (req, res) => {
  try {
    const { programId } = req.query;

    // Baris per batch/kelas, sudah include invoice yang TIDAK terhubung ke kelas
    // (program_id/batch_name NULL) supaya tidak hilang dari total keseluruhan.
    let rowsQuery = `
      SELECT
        p.id as program_id,
        p.name as program_name,
        p.type as program_type,
        c.id as class_id,
        c.batch_name as batch_name,
        c.status as class_status,
        COUNT(DISTINCT i.id) as invoice_count,
        COALESCE(SUM(i.total), 0) as total_billed,
        COALESCE(SUM(
          (SELECT COALESCE(SUM(pay.amount), 0) FROM payments pay WHERE pay.invoice_id = i.id)
        ), 0) as total_paid
      FROM invoices i
      LEFT JOIN enrollments e ON i.enrollment_id = e.id
      LEFT JOIN classes c ON e.class_id = c.id
      LEFT JOIN programs p ON c.program_id = p.id
      WHERE i.status != 'cancelled'`;
    const params = [];
    if (programId) {
      rowsQuery += ` AND p.id = ?`;
      params.push(programId);
    }
    rowsQuery += ` GROUP BY p.id, c.id ORDER BY p.name ASC, c.start_date DESC`;

    const rawRows = db.prepare(rowsQuery).all(...params);

    // Susun jadi struktur per program > per batch, + hitung sisa tagihan & persentase
    const programsMap = new Map();
    for (const r of rawRows) {
      const pKey = r.program_id || "__no_program__";
      if (!programsMap.has(pKey)) {
        programsMap.set(pKey, {
          program_id: r.program_id,
          program_name: r.program_name || "Tanpa Program (invoice manual)",
          program_type: r.program_type || null,
          total_billed: 0,
          total_paid: 0,
          total_outstanding: 0,
          invoice_count: 0,
          payment_rate: 0,
          batches: [],
        });
      }
      const prog = programsMap.get(pKey);
      const outstanding = r.total_billed - r.total_paid;
      const rate =
        r.total_billed > 0 ? (r.total_paid / r.total_billed) * 100 : 0;

      prog.batches.push({
        class_id: r.class_id,
        batch_name: r.batch_name || "Tanpa Batch",
        class_status: r.class_status,
        invoice_count: r.invoice_count,
        total_billed: r.total_billed,
        total_paid: r.total_paid,
        total_outstanding: outstanding,
        payment_rate: Math.round(rate * 10) / 10,
      });

      prog.total_billed += r.total_billed;
      prog.total_paid += r.total_paid;
      prog.invoice_count += r.invoice_count;
    }

    const programsArr = Array.from(programsMap.values()).map((p) => {
      p.total_outstanding = p.total_billed - p.total_paid;
      p.payment_rate =
        p.total_billed > 0
          ? Math.round((p.total_paid / p.total_billed) * 1000) / 10
          : 0;
      return p;
    });

    // Grand total lintas program
    const grandTotal = programsArr.reduce(
      (acc, p) => {
        acc.total_billed += p.total_billed;
        acc.total_paid += p.total_paid;
        acc.invoice_count += p.invoice_count;
        return acc;
      },
      { total_billed: 0, total_paid: 0, invoice_count: 0 },
    );
    grandTotal.total_outstanding =
      grandTotal.total_billed - grandTotal.total_paid;
    grandTotal.payment_rate =
      grandTotal.total_billed > 0
        ? Math.round((grandTotal.total_paid / grandTotal.total_billed) * 1000) /
          10
        : 0;

    res.json({
      success: true,
      data: {
        programs: programsArr,
        grandTotal,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET all invoices
router.get("/invoices", (req, res) => {
  try {
    const { status, search } = req.query;
    let query = `
      SELECT i.*, s.full_name as student_name, s.email as student_email,
             p.id as program_id, p.name as program_name, p.type as program_type,
             c.id as class_id, c.batch_name, c.status as class_status
      FROM invoices i
      JOIN students s ON i.student_id = s.id
      LEFT JOIN enrollments e ON i.enrollment_id = e.id
      LEFT JOIN classes c ON e.class_id = c.id
      LEFT JOIN programs p ON c.program_id = p.id
      WHERE 1=1`;
    const params = [];
    if (status) {
      query += ` AND i.status = ?`;
      params.push(status);
    }
    if (search) {
      query += ` AND (s.full_name LIKE ? OR i.invoice_number LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }
    query += ` ORDER BY i.created_at DESC`;
    res.json({ success: true, data: db.prepare(query).all(...params) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET single invoice
router.get("/invoices/:id", (req, res) => {
  try {
    const invoice = db
      .prepare(
        `SELECT i.*, s.full_name as student_name, s.email as student_email, s.phone as student_phone,
                p.id as program_id, p.name as program_name, p.type as program_type,
                c.id as class_id, c.batch_name, c.status as class_status
         FROM invoices i
         JOIN students s ON i.student_id = s.id
         LEFT JOIN enrollments e ON i.enrollment_id = e.id
         LEFT JOIN classes c ON e.class_id = c.id
         LEFT JOIN programs p ON c.program_id = p.id
         WHERE i.id = ?`,
      )
      .get(req.params.id);
    if (!invoice)
      return res
        .status(404)
        .json({ success: false, error: "Invoice not found" });
    const payments = db
      .prepare(
        `SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date DESC`,
      )
      .all(req.params.id);
    res.json({ success: true, data: { ...invoice, payments } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST create invoice
router.post("/invoices", (req, res) => {
  try {
    const { student_id, enrollment_id, amount, discount, due_date, notes } =
      req.body;
    if (!student_id || !amount)
      return res
        .status(400)
        .json({ success: false, error: "student_id dan amount wajib diisi" });
    const id = uuidv4();
    const disc = discount || 0;
    const total = amount - disc;
    // Auto-generate invoice number — pakai prefix dari settings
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
      `INSERT INTO invoices (id,invoice_number,student_id,enrollment_id,amount,discount,total,due_date,notes) VALUES (?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      invoice_number,
      student_id,
      enrollment_id || null,
      amount,
      disc,
      total,
      due_date || null,
      notes || null,
    );
    res.status(201).json({
      success: true,
      data: db.prepare(`SELECT * FROM invoices WHERE id = ?`).get(id),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST add payment
router.post("/invoices/:id/pay", (req, res) => {
  try {
    const { amount, payment_date, method, reference, notes } = req.body;
    if (!amount)
      return res
        .status(400)
        .json({ success: false, error: "Jumlah pembayaran wajib diisi" });
    const invoice = db
      .prepare(`SELECT * FROM invoices WHERE id = ?`)
      .get(req.params.id);
    if (!invoice)
      return res
        .status(404)
        .json({ success: false, error: "Invoice not found" });
    const pid = uuidv4();
    db.prepare(
      `INSERT INTO payments (id,invoice_id,amount,payment_date,method,reference,notes) VALUES (?,?,?,?,?,?,?)`,
    ).run(
      pid,
      req.params.id,
      amount,
      payment_date || new Date().toISOString().split("T")[0],
      method || "transfer",
      reference || null,
      notes || null,
    );
    // Update invoice status
    const totalPaid = db
      .prepare(
        `SELECT COALESCE(SUM(amount),0) as total FROM payments WHERE invoice_id = ?`,
      )
      .get(req.params.id);
    let newStatus = "unpaid";
    if (totalPaid.total >= invoice.total) newStatus = "paid";
    else if (totalPaid.total > 0) newStatus = "partial";
    db.prepare(
      `UPDATE invoices SET status=?, paid_date=?, payment_method=?, updated_at=datetime('now') WHERE id=?`,
    ).run(
      newStatus,
      newStatus === "paid"
        ? payment_date || new Date().toISOString().split("T")[0]
        : null,
      method || "transfer",
      req.params.id,
    );
    res.json({
      success: true,
      data: db
        .prepare(`SELECT * FROM invoices WHERE id = ?`)
        .get(req.params.id),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT edit invoice
router.put("/invoices/:id", (req, res) => {
  try {
    const { amount, discount, due_date, notes, enrollment_id } = req.body;
    if (!amount)
      return res
        .status(400)
        .json({ success: false, error: "Jumlah wajib diisi" });
    const disc = parseFloat(discount) || 0;
    const total = parseFloat(amount) - disc;
    db.prepare(
      `UPDATE invoices SET enrollment_id=?,amount=?,discount=?,total=?,due_date=?,notes=?,updated_at=datetime('now') WHERE id=?`,
    ).run(
      enrollment_id || null,
      parseFloat(amount),
      disc,
      total,
      due_date || null,
      notes || null,
      req.params.id,
    );
    res.json({
      success: true,
      data: db
        .prepare(`SELECT * FROM invoices WHERE id = ?`)
        .get(req.params.id),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update invoice status
router.patch("/invoices/:id/status", (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ["unpaid", "partial", "paid", "cancelled", "refunded"];
    if (!allowed.includes(status))
      return res
        .status(400)
        .json({ success: false, error: "Status tidak valid" });
    db.prepare(
      `UPDATE invoices SET status=?, updated_at=datetime('now') WHERE id=?`,
    ).run(status, req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
