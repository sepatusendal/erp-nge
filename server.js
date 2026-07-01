const express = require("express");
const cors = require("cors");
const path = require("path");
const session = require("express-session");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(
  session({
    name: "nufa.sid",
    secret: process.env.SESSION_SECRET || "nufa-erp-dev-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 8, // 8 jam
    },
  }),
);
app.use(express.static(path.join(__dirname, "public")));

// ── Auth middleware ────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  return res.status(401).json({ success: false, error: "Belum login" });
}

// ── Role middleware ────────────────────────────────────────────────────────────
// Dipasang SETELAH requireAuth. Mengambil role user dari DB (bukan dari session
// saja) supaya kalau role diubah admin di tengah sesi aktif, langsung berlaku.
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    try {
      const db = require("./database");
      const user = db
        .prepare(`SELECT role FROM users WHERE id = ?`)
        .get(req.session.userId);
      if (!user) {
        return res.status(401).json({ success: false, error: "Belum login" });
      }
      if (!allowedRoles.includes(user.role)) {
        return res.status(403).json({
          success: false,
          error: "Anda tidak memiliki akses ke fitur ini",
        });
      }
      req.userRole = user.role;
      next();
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  };
}

// Routes — /api/auth terbuka, semua lainnya wajib login
app.use("/api/auth", require("./routes/auth"));
app.use(
  "/api/students",
  requireAuth,
  requireRole("admin", "staff"),
  require("./routes/students"),
);
app.use(
  "/api/programs",
  requireAuth,
  requireRole("admin", "staff"),
  require("./routes/programs"),
);
app.use(
  "/api/finance",
  requireAuth,
  requireRole("admin", "finance"),
  require("./routes/finance"),
);
app.use("/api/hr", requireAuth, requireRole("admin"), require("./routes/hr"));
app.use("/api/settings", requireAuth, require("./routes/settings"));
app.use(
  "/api/users",
  requireAuth,
  requireRole("admin"),
  require("./routes/users"),
);
app.use(
  "/api/export",
  requireAuth,
  requireRole("admin", "staff", "finance"),
  require("./routes/export"),
);

// Dashboard stats
app.get("/api/dashboard", requireAuth, (req, res) => {
  try {
    const db = require("./database");
    const totalStudents = db
      .prepare(`SELECT COUNT(*) as c FROM students WHERE status='active'`)
      .get();
    const totalPrograms = db
      .prepare(`SELECT COUNT(*) as c FROM programs WHERE status='active'`)
      .get();
    const activeClasses = db
      .prepare(`SELECT COUNT(*) as c FROM classes WHERE status='ongoing'`)
      .get();
    const totalEnrollments = db
      .prepare(`SELECT COUNT(*) as c FROM enrollments`)
      .get();
    const revenue = db
      .prepare(`SELECT COALESCE(SUM(amount),0) as total FROM payments`)
      .get();
    const unpaidInvoices = db
      .prepare(
        `SELECT COUNT(*) as c, COALESCE(SUM(total),0) as total FROM invoices WHERE status IN ('unpaid','partial')`,
      )
      .get();
    const activeStaff = db
      .prepare(`SELECT COUNT(*) as c FROM staff WHERE status='active'`)
      .get();
    const recentStudents = db
      .prepare(
        `SELECT id, full_name, email, status, joined_date, created_at FROM students ORDER BY created_at DESC LIMIT 5`,
      )
      .all();
    const recentInvoices = db
      .prepare(
        `SELECT i.invoice_number, i.total, i.status, s.full_name as student_name FROM invoices i JOIN students s ON i.student_id = s.id ORDER BY i.created_at DESC LIMIT 5`,
      )
      .all();
    const upcomingClasses = db
      .prepare(
        `SELECT c.batch_name, c.start_date, c.location, p.name as program_name FROM classes c JOIN programs p ON c.program_id = p.id WHERE c.status IN ('upcoming','ongoing') ORDER BY c.start_date LIMIT 5`,
      )
      .all();

    res.json({
      success: true,
      data: {
        stats: {
          totalStudents: totalStudents.c,
          totalPrograms: totalPrograms.c,
          activeClasses: activeClasses.c,
          totalEnrollments: totalEnrollments.c,
          totalRevenue: revenue.total,
          unpaidAmount: unpaidInvoices.total,
          unpaidCount: unpaidInvoices.c,
          activeStaff: activeStaff.c,
        },
        recentStudents,
        recentInvoices,
        upcomingClasses,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// SPA fallback
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║   🌐 NUFA GLOBAL EDUCATION ERP          ║
  ║   Server running on http://localhost:${PORT} ║
  ╚══════════════════════════════════════════╝
  `);
});
