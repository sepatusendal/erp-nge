const express = require("express");
const router = express.Router();
const db = require("../database");

function getCurrentUserRole(req) {
  const user = db
    .prepare(`SELECT role FROM users WHERE id = ?`)
    .get(req.session.userId);
  return user ? user.role : null;
}

// GET /api/settings — ambil semua settings sebagai object { key: value }
// Boleh diakses semua role yang sudah login (dipakai utk currency, judul invoice, dll)
router.get("/", (req, res) => {
  try {
    const rows = db.prepare(`SELECT key, value FROM app_settings`).all();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/settings — update beberapa settings sekaligus (HANYA admin)
// body: { org_name, org_tagline, invoice_prefix, invoice_footer_note, currency, ... }
router.put("/", (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: "Belum login" });
    }
    if (getCurrentUserRole(req) !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Hanya admin yang bisa mengubah pengaturan organisasi",
      });
    }
    const allowedKeys = [
      "org_name",
      "org_tagline",
      "invoice_prefix",
      "invoice_footer_note",
      "currency",
    ];
    const upsert = db.prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    );
    const tx = db.transaction((entries) => {
      for (const [k, v] of entries) {
        if (allowedKeys.includes(k))
          upsert.run(k, v === null || v === undefined ? "" : String(v));
      }
    });
    tx(Object.entries(req.body || {}));

    const rows = db.prepare(`SELECT key, value FROM app_settings`).all();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
