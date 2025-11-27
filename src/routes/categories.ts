import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/", async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM skill_categories ORDER BY name");
  res.json(rows);
});

router.post("/", requireAuth, async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: "name required" });
  const [resInsert] = await pool.query("INSERT INTO skill_categories (name, description) VALUES (?, ?)", [name, description || null]);
  const insertId = (resInsert as any).insertId;
  const [rows] = await pool.query("SELECT * FROM skill_categories WHERE id = ?", [insertId]);
  res.status(201).json((rows as any[])[0]);
});

router.put("/:id", requireAuth, async (req, res) => {
  const id = req.params.id;
  const { name, description } = req.body;
  await pool.query("UPDATE skill_categories SET name = ?, description = ? WHERE id = ?", [name, description || null, id]);
  const [rows] = await pool.query("SELECT * FROM skill_categories WHERE id = ?", [id]);
  res.json((rows as any[])[0]);
});

router.delete("/:id", requireAuth, async (req, res) => {
  const id = req.params.id;
  await pool.query("DELETE FROM skill_categories WHERE id = ?", [id]);
  res.json({ success: true });
});

export default router;
