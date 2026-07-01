const express = require("express");
const router = express.Router();
const db = require("../database");
const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");

// Helper: batasi route export sesuai domain menu (students/programs -> admin+staff,
// finance -> admin+finance). invoices PDF dianggap dokumen keuangan juga.
function onlyRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.userRole)) {
      return res.status(403).json({
        success: false,
        error: "Anda tidak memiliki akses untuk export ini",
      });
    }
    next();
  };
}

const fmtIDR = (n) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(n || 0);

function styleHeaderRow(row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2383E2" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
}

function autoWidth(sheet) {
  sheet.columns.forEach((col) => {
    let max = 10;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? String(cell.value).length : 0;
      if (len > max) max = len;
    });
    col.width = Math.min(max + 2, 50);
  });
}

async function sendWorkbook(res, workbook, filename) {
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  await workbook.xlsx.write(res);
  res.end();
}

// GET /api/export/students.xlsx
router.get("/students.xlsx", onlyRole("admin", "staff"), async (req, res) => {
  try {
    const students = db
      .prepare(
        `SELECT s.*, COUNT(DISTINCT e.id) as total_enrollments
         FROM students s LEFT JOIN enrollments e ON s.id = e.student_id
         GROUP BY s.id ORDER BY s.created_at DESC`,
      )
      .all();

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Peserta Didik");
    sheet.columns = [
      { header: "Nama Lengkap", key: "full_name" },
      { header: "Email", key: "email" },
      { header: "No. HP", key: "phone" },
      { header: "Tanggal Lahir", key: "birth_date" },
      { header: "Asal Sekolah/Institusi", key: "origin_school" },
      { header: "Status", key: "status" },
      { header: "Tanggal Bergabung", key: "joined_date" },
      { header: "Total Kelas Diikuti", key: "total_enrollments" },
      { header: "Alamat", key: "address" },
      { header: "Kontak Darurat", key: "emergency_contact" },
      { header: "No. HP Darurat", key: "emergency_phone" },
      { header: "Catatan", key: "notes" },
    ];
    sheet.addRows(students);
    styleHeaderRow(sheet.getRow(1));
    autoWidth(sheet);

    await sendWorkbook(res, workbook, "peserta-didik-nufa.xlsx");
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/export/programs.xlsx
router.get("/programs.xlsx", onlyRole("admin", "staff"), async (req, res) => {
  try {
    const programs = db
      .prepare(
        `SELECT p.*, COUNT(DISTINCT c.id) as total_classes, COUNT(DISTINCT e.id) as total_enrollments
         FROM programs p
         LEFT JOIN classes c ON p.id = c.program_id
         LEFT JOIN enrollments e ON c.id = e.class_id
         GROUP BY p.id ORDER BY p.created_at DESC`,
      )
      .all();
    const classes = db
      .prepare(
        `SELECT c.*, p.name as program_name, p.type as program_type, COUNT(e.id) as enrolled_count
         FROM classes c
         JOIN programs p ON c.program_id = p.id
         LEFT JOIN enrollments e ON c.id = e.class_id
         GROUP BY c.id ORDER BY c.start_date DESC`,
      )
      .all();

    const workbook = new ExcelJS.Workbook();

    const progSheet = workbook.addWorksheet("Program");
    progSheet.columns = [
      { header: "Nama Program", key: "name" },
      { header: "Tipe", key: "type" },
      { header: "Durasi (hari)", key: "duration_days" },
      { header: "Harga", key: "price" },
      { header: "Kapasitas/Kelas", key: "capacity" },
      { header: "Total Kelas", key: "total_classes" },
      { header: "Total Peserta", key: "total_enrollments" },
      { header: "Status", key: "status" },
      { header: "Deskripsi", key: "description" },
    ];
    progSheet.addRows(programs);
    styleHeaderRow(progSheet.getRow(1));
    autoWidth(progSheet);

    const classSheet = workbook.addWorksheet("Kelas & Batch");
    classSheet.columns = [
      { header: "Program", key: "program_name" },
      { header: "Tipe Program", key: "program_type" },
      { header: "Nama Batch", key: "batch_name" },
      { header: "Instruktur", key: "instructor" },
      { header: "Lokasi", key: "location" },
      { header: "Mulai", key: "start_date" },
      { header: "Selesai", key: "end_date" },
      { header: "Maks Peserta", key: "max_students" },
      { header: "Peserta Terdaftar", key: "enrolled_count" },
      { header: "Status", key: "status" },
      { header: "Catatan", key: "notes" },
    ];
    classSheet.addRows(classes);
    styleHeaderRow(classSheet.getRow(1));
    autoWidth(classSheet);

    await sendWorkbook(res, workbook, "program-kelas-nufa.xlsx");
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/export/finance.xlsx
router.get("/finance.xlsx", async (req, res) => {
  try {
    const invoices = db
      .prepare(
        `SELECT i.*, s.full_name as student_name, s.email as student_email,
                p.name as program_name, c.batch_name
         FROM invoices i
         JOIN students s ON i.student_id = s.id
         LEFT JOIN enrollments e ON i.enrollment_id = e.id
         LEFT JOIN classes c ON e.class_id = c.id
         LEFT JOIN programs p ON c.program_id = p.id
         ORDER BY i.created_at DESC`,
      )
      .all();
    const payments = db
      .prepare(
        `SELECT pay.*, i.invoice_number, s.full_name as student_name
         FROM payments pay
         JOIN invoices i ON pay.invoice_id = i.id
         JOIN students s ON i.student_id = s.id
         ORDER BY pay.payment_date DESC`,
      )
      .all();

    const workbook = new ExcelJS.Workbook();

    const invSheet = workbook.addWorksheet("Invoice");
    invSheet.columns = [
      { header: "No. Invoice", key: "invoice_number" },
      { header: "Peserta", key: "student_name" },
      { header: "Email", key: "student_email" },
      { header: "Program", key: "program_name" },
      { header: "Kelas/Batch", key: "batch_name" },
      { header: "Jumlah", key: "amount" },
      { header: "Diskon", key: "discount" },
      { header: "Total", key: "total" },
      { header: "Status", key: "status" },
      { header: "Jatuh Tempo", key: "due_date" },
      { header: "Tanggal Lunas", key: "paid_date" },
      { header: "Metode Bayar", key: "payment_method" },
      { header: "Catatan", key: "notes" },
    ];
    invSheet.addRows(invoices);
    styleHeaderRow(invSheet.getRow(1));
    autoWidth(invSheet);

    const paySheet = workbook.addWorksheet("Pembayaran");
    paySheet.columns = [
      { header: "No. Invoice", key: "invoice_number" },
      { header: "Peserta", key: "student_name" },
      { header: "Jumlah Bayar", key: "amount" },
      { header: "Tanggal Bayar", key: "payment_date" },
      { header: "Metode", key: "method" },
      { header: "Referensi", key: "reference" },
      { header: "Catatan", key: "notes" },
    ];
    paySheet.addRows(payments);
    styleHeaderRow(paySheet.getRow(1));
    autoWidth(paySheet);

    await sendWorkbook(res, workbook, "keuangan-nufa.xlsx");
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/export/hr.xlsx
router.get("/hr.xlsx", async (req, res) => {
  try {
    const staff = db
      .prepare(`SELECT * FROM staff ORDER BY created_at DESC`)
      .all();

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Staff & HR");
    sheet.columns = [
      { header: "Nama Lengkap", key: "full_name" },
      { header: "Email", key: "email" },
      { header: "No. HP", key: "phone" },
      { header: "Posisi", key: "position" },
      { header: "Departemen", key: "department" },
      { header: "Tanggal Bergabung", key: "join_date" },
      { header: "Gaji", key: "salary" },
      { header: "Status", key: "status" },
      { header: "Alamat", key: "address" },
      { header: "Catatan", key: "notes" },
    ];
    sheet.addRows(staff);
    styleHeaderRow(sheet.getRow(1));
    autoWidth(sheet);

    await sendWorkbook(res, workbook, "staff-hr-nufa.xlsx");
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/export/invoices/:id.pdf
router.get("/invoices/:id/pdf", async (req, res) => {
  try {
    const invoice = db
      .prepare(
        `SELECT i.*, s.full_name as student_name, s.email as student_email, s.phone as student_phone, s.address as student_address,
                p.name as program_name, c.batch_name
         FROM invoices i
         JOIN students s ON i.student_id = s.id
         LEFT JOIN enrollments e ON i.enrollment_id = e.id
         LEFT JOIN classes c ON e.class_id = c.id
         LEFT JOIN programs p ON c.program_id = p.id
         WHERE i.id = ?`,
      )
      .get(req.params.id);
    if (!invoice) {
      return res
        .status(404)
        .json({ success: false, error: "Invoice tidak ditemukan" });
    }
    const payments = db
      .prepare(
        `SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date ASC`,
      )
      .all(req.params.id);

    const settingsRows = db
      .prepare(`SELECT key, value FROM app_settings`)
      .all();
    const settings = {};
    for (const r of settingsRows) settings[r.key] = r.value;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="invoice-${invoice.invoice_number}.pdf"`,
    );

    const doc = new PDFDocument({ size: "A4", margin: 50 });
    doc.pipe(res);

    // Header
    doc
      .fontSize(20)
      .fillColor("#2383E2")
      .text(settings.org_name || "Nufa Global Education", { align: "left" });
    doc
      .fontSize(9)
      .fillColor("#787774")
      .text(settings.org_tagline || "", { align: "left" });
    doc.moveDown(1.5);

    doc
      .fontSize(16)
      .fillColor("#37352f")
      .text(`INVOICE  ${invoice.invoice_number}`, { align: "left" });
    doc.moveDown(0.5);

    const statusLabel = {
      unpaid: "BELUM BAYAR",
      partial: "BAYAR SEBAGIAN",
      paid: "LUNAS",
      cancelled: "DIBATALKAN",
      refunded: "REFUND",
    };
    doc
      .fontSize(10)
      .fillColor("#787774")
      .text(`Status: ${statusLabel[invoice.status] || invoice.status}`);
    doc.moveDown(1);

    // Bill to
    doc
      .fontSize(11)
      .fillColor("#37352f")
      .text("Ditagihkan kepada:", { underline: false });
    doc.fontSize(10).fillColor("#37352f").text(invoice.student_name);
    doc.fillColor("#787774").text(invoice.student_email);
    if (invoice.student_phone) doc.text(invoice.student_phone);
    if (invoice.student_address) doc.text(invoice.student_address);
    doc.moveDown(1);

    if (invoice.due_date) {
      doc
        .fontSize(10)
        .fillColor("#787774")
        .text(`Jatuh tempo: ${invoice.due_date}`);
      doc.moveDown(1);
    }

    // Table-ish breakdown
    const tableTop = doc.y;
    doc.fontSize(10).fillColor("#37352f");
    doc.text("Keterangan", 50, tableTop, { width: 300 });
    doc.text("Jumlah", 360, tableTop, { width: 180, align: "right" });
    doc
      .moveTo(50, tableTop + 18)
      .lineTo(540, tableTop + 18)
      .strokeColor("#e9e9e7")
      .stroke();

    let y = tableTop + 26;
    doc.text(
      invoice.program_name
        ? `${invoice.program_name}${invoice.batch_name ? " — " + invoice.batch_name : ""}`
        : invoice.notes || "Biaya Program",
      50,
      y,
      { width: 300 },
    );
    doc.text(fmtIDR(invoice.amount), 360, y, { width: 180, align: "right" });
    y += 20;

    if (invoice.discount && invoice.discount > 0) {
      doc.text("Diskon", 50, y, { width: 300 });
      doc.text(`- ${fmtIDR(invoice.discount)}`, 360, y, {
        width: 180,
        align: "right",
      });
      y += 20;
    }

    doc.moveTo(50, y).lineTo(540, y).strokeColor("#e9e9e7").stroke();
    y += 10;

    doc.fontSize(12).fillColor("#37352f").text("TOTAL", 50, y, { width: 300 });
    doc
      .fontSize(12)
      .fillColor("#2383E2")
      .text(fmtIDR(invoice.total), 360, y, { width: 180, align: "right" });
    y += 36;

    if (payments.length) {
      doc.fontSize(11).fillColor("#37352f").text("Riwayat Pembayaran", 50, y);
      y += 18;
      doc.fontSize(9).fillColor("#787774");
      for (const p of payments) {
        doc.text(
          `${p.payment_date}  ·  ${p.method || "-"}  ·  ${fmtIDR(p.amount)}${p.reference ? "  ·  Ref: " + p.reference : ""}`,
          50,
          y,
        );
        y += 14;
      }
      y += 10;
    }

    doc
      .fontSize(9)
      .fillColor("#a8a49e")
      .text(settings.invoice_footer_note || "", 50, y, {
        width: 490,
      });

    doc.end();
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: err.message });
    } else {
      res.end();
    }
  }
});

module.exports = router;
