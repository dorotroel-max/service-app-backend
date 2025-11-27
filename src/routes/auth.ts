import { Router } from "express";
import { pool } from "../db";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

const router = Router();

// Register route (for initial setup) - returns 201 if created
router.post("/register", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "username and password required" });
  const [rows] = await pool.query("SELECT id FROM users WHERE username = ?", [username]);
  if ((rows as any[]).length > 0) return res.status(400).json({ error: "username taken" });
  const hash = await bcrypt.hash(password, 10);
  await pool.query("INSERT INTO users (username, password_hash) VALUES (?, ?)", [username, hash]);
  res.status(201).json({ success: true });
});

// Login
router.post("/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "username and password required" });
  try {
    console.log("[auth] login attempt for:", { username });
    const [rows] = await pool.query("SELECT * FROM users WHERE username = ?", [username]);
    const user = (rows as any[])[0];
    if (!user) {
      console.warn("[auth] user not found:", username);
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const ok = await bcrypt.compare(password, user.password_hash);
    console.log('[auth] password compare result for', username, ':', ok);
    if (!ok) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const secret = process.env.JWT_SECRET || "secret";
    const token = jwt.sign({ id: user.id, username: user.username }, secret, { expiresIn: "8h" });
    res.json({ token });
  } catch (err: any) {
    console.error('[auth] login error:', err?.message || err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
