const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const db = require("../database");
const { v4: uuidv4 } = require("uuid");

const VALID_ROLES = ["admin", "staff", "finance"];

// GET semua user (tanpa password_hash)
router.get("/", (req, res) => {
  try {
    const users = db
      .prepare(
        `SELECT id, username, full_name, role, created_at, updated_at FROM users ORDER BY created_at ASC`,
      )
      .all();
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST buat user baru
router.post("/", (req, res) => {
  try {
    const { username, password, full_name, role } = req.body;
    if (!username || !password || !full_name) {
      return res.status(400).json({
        success: false,
        error: "Username, password, dan nama lengkap wajib diisi",
      });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ success: false, error: "Password minimal 6 karakter" });
    }
    const finalRole = role || "staff";
    if (!VALID_ROLES.includes(finalRole)) {
      return res
        .status(400)
        .json({ success: false, error: "Role tidak valid" });
    }
    const id = uuidv4();
    const hash = bcrypt.hashSync(password, 10);
    db.prepare(
      `INSERT INTO users (id, username, password_hash, full_name, role) VALUES (?,?,?,?,?)`,
    ).run(id, username.trim(), hash, full_name.trim(), finalRole);
    const user = db
      .prepare(
        `SELECT id, username, full_name, role, created_at, updated_at FROM users WHERE id = ?`,
      )
      .get(id);
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    if (err.message.includes("UNIQUE"))
      return res
        .status(400)
        .json({ success: false, error: "Username sudah dipakai" });
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update user (nama, role, opsional reset password)
router.put("/:id", (req, res) => {
  try {
    const { full_name, role, password } = req.body;
    if (!full_name) {
      return res
        .status(400)
        .json({ success: false, error: "Nama lengkap wajib diisi" });
    }
    const finalRole = role || "staff";
    if (!VALID_ROLES.includes(finalRole)) {
      return res
        .status(400)
        .json({ success: false, error: "Role tidak valid" });
    }
    const target = db
      .prepare(`SELECT * FROM users WHERE id = ?`)
      .get(req.params.id);
    if (!target)
      return res
        .status(404)
        .json({ success: false, error: "User tidak ditemukan" });

    // Cegah admin terakhir kehilangan role admin-nya sendiri (lock-out protection)
    if (target.role === "admin" && finalRole !== "admin") {
      const adminCount = db
        .prepare(`SELECT COUNT(*) as c FROM users WHERE role='admin'`)
        .get();
      if (adminCount.c <= 1) {
        return res.status(400).json({
          success: false,
          error:
            "Tidak bisa mengubah role admin terakhir. Buat admin lain dahulu.",
        });
      }
    }

    if (password) {
      if (password.length < 6) {
        return res
          .status(400)
          .json({ success: false, error: "Password minimal 6 karakter" });
      }
      const hash = bcrypt.hashSync(password, 10);
      db.prepare(
        `UPDATE users SET full_name=?, role=?, password_hash=?, updated_at=datetime('now') WHERE id=?`,
      ).run(full_name.trim(), finalRole, hash, req.params.id);
    } else {
      db.prepare(
        `UPDATE users SET full_name=?, role=?, updated_at=datetime('now') WHERE id=?`,
      ).run(full_name.trim(), finalRole, req.params.id);
    }
    const user = db
      .prepare(
        `SELECT id, username, full_name, role, created_at, updated_at FROM users WHERE id = ?`,
      )
      .get(req.params.id);
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE user
router.delete("/:id", (req, res) => {
  try {
    if (req.params.id === req.session.userId) {
      return res.status(400).json({
        success: false,
        error: "Tidak bisa menghapus akun Anda sendiri yang sedang login",
      });
    }
    const target = db
      .prepare(`SELECT * FROM users WHERE id = ?`)
      .get(req.params.id);
    if (!target)
      return res
        .status(404)
        .json({ success: false, error: "User tidak ditemukan" });
    if (target.role === "admin") {
      const adminCount = db
        .prepare(`SELECT COUNT(*) as c FROM users WHERE role='admin'`)
        .get();
      if (adminCount.c <= 1) {
        return res.status(400).json({
          success: false,
          error: "Tidak bisa menghapus admin terakhir",
        });
      }
    }
    db.prepare(`DELETE FROM users WHERE id = ?`).run(req.params.id);
    res.json({ success: true, message: "User berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
