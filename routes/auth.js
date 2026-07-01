const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const db = require("../database");

// POST /api/auth/login
router.post("/login", (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res
        .status(400)
        .json({ success: false, error: "Username dan password wajib diisi" });
    }
    const user = db
      .prepare(`SELECT * FROM users WHERE username = ?`)
      .get(username.trim());
    if (!user) {
      return res
        .status(401)
        .json({ success: false, error: "Username atau password salah" });
    }
    const valid = bcrypt.compareSync(password, user.password_hash);
    if (!valid) {
      return res
        .status(401)
        .json({ success: false, error: "Username atau password salah" });
    }

    req.session.userId = user.id;
    req.session.username = user.username;

    res.json({
      success: true,
      data: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err)
      return res.status(500).json({ success: false, error: err.message });
    res.clearCookie("nufa.sid");
    res.json({ success: true, message: "Logout berhasil" });
  });
});

// GET /api/auth/me — cek sesi aktif
router.get("/me", (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, error: "Belum login" });
  }
  const user = db
    .prepare(`SELECT id, username, full_name, role FROM users WHERE id = ?`)
    .get(req.session.userId);
  if (!user) {
    return res.status(401).json({ success: false, error: "Belum login" });
  }
  res.json({ success: true, data: user });
});

// PUT /api/auth/password — ganti password (harus login)
router.put("/password", (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: "Belum login" });
    }
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({
        success: false,
        error: "Password lama dan password baru wajib diisi",
      });
    }
    if (new_password.length < 6) {
      return res.status(400).json({
        success: false,
        error: "Password baru minimal 6 karakter",
      });
    }
    const user = db
      .prepare(`SELECT * FROM users WHERE id = ?`)
      .get(req.session.userId);
    if (!user) {
      return res.status(401).json({ success: false, error: "Belum login" });
    }
    const valid = bcrypt.compareSync(current_password, user.password_hash);
    if (!valid) {
      return res
        .status(400)
        .json({ success: false, error: "Password lama tidak sesuai" });
    }
    const newHash = bcrypt.hashSync(new_password, 10);
    db.prepare(
      `UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(newHash, user.id);
    res.json({ success: true, message: "Password berhasil diperbarui" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/auth/profile — update nama / username (harus login)
router.put("/profile", (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: "Belum login" });
    }
    const { full_name, username } = req.body;
    if (!full_name || !username) {
      return res
        .status(400)
        .json({ success: false, error: "Nama dan username wajib diisi" });
    }
    db.prepare(
      `UPDATE users SET full_name = ?, username = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(full_name.trim(), username.trim(), req.session.userId);
    req.session.username = username.trim();
    const user = db
      .prepare(`SELECT id, username, full_name, role FROM users WHERE id = ?`)
      .get(req.session.userId);
    res.json({ success: true, data: user });
  } catch (err) {
    if (err.message.includes("UNIQUE")) {
      return res
        .status(400)
        .json({ success: false, error: "Username sudah dipakai" });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
