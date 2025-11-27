import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/", async (req, res) => {
  const { category, search, status } = req.query;
  let sql = "SELECT o.*, c.name as category_name FROM opportunities o LEFT JOIN skill_categories c ON o.category_id = c.id";
  const params: any[] = [];
  const where: string[] = [];
  if (category) { where.push("o.category_id = ?"); params.push(category); }
  if (status) { where.push("o.status = ?"); params.push(status); }
  if (search) { where.push("(o.title LIKE ? OR o.description LIKE ?)"); params.push(`%${search}%`, `%${search}%`); }
  if (where.length) sql += " WHERE " + where.join(" AND ");
  sql += " ORDER BY o.date_needed ASC";
  const [rows] = await pool.query(sql, params);
  res.json(rows);
});

router.get("/:id", async (req, res) => {
  const id = req.params.id;
  const [rows] = await pool.query("SELECT o.*, c.name as category_name FROM opportunities o LEFT JOIN skill_categories c ON o.category_id = c.id WHERE o.id = ?", [id]);
  const opportunity = (rows as any[])[0];
  if (!opportunity) return res.status(404).json({ error: "Not found" });
  res.json(opportunity);
});

router.post("/", requireAuth, async (req, res) => {
  const { title, description, category_id, location, date_needed, volunteers_needed } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  
  try {
    const catId = category_id ? parseInt(category_id) : null;
    const volNeeded = volunteers_needed ? parseInt(volunteers_needed) : 1;
    
    const [result] = await pool.query(
      "INSERT INTO opportunities (title, description, category_id, location, date_needed, volunteers_needed) VALUES (?, ?, ?, ?, ?, ?)", 
      [title, description || "", catId || null, location || "", date_needed || null, volNeeded]
    );
    const insertId = (result as any).insertId;
    const [rows] = await pool.query("SELECT o.*, c.name as category_name FROM opportunities o LEFT JOIN skill_categories c ON o.category_id = c.id WHERE o.id = ?", [insertId]);
    res.status(201).json((rows as any[])[0]);
  } catch (err: any) {
    console.error("Error creating opportunity:", err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

router.put("/:id", requireAuth, async (req, res) => {
  const id = req.params.id;
  const { title, description, category_id, location, date_needed, volunteers_needed, status } = req.body;
  
  try {
    const catId = category_id ? parseInt(category_id) : null;
    const volNeeded = volunteers_needed ? parseInt(volunteers_needed) : 1;
    
    await pool.query(
      "UPDATE opportunities SET title = ?, description = ?, category_id = ?, location = ?, date_needed = ?, volunteers_needed = ?, status = ? WHERE id = ?", 
      [title, description || "", catId || null, location || "", date_needed || null, volNeeded, status || 'open', id]
    );
    const [rows] = await pool.query("SELECT o.*, c.name as category_name FROM opportunities o LEFT JOIN skill_categories c ON o.category_id = c.id WHERE o.id = ?", [id]);
    res.json((rows as any[])[0]);
  } catch (err: any) {
    console.error("Error updating opportunity:", err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await pool.query("DELETE FROM opportunities WHERE id = ?", [id]);
    res.json({ success: true });
  } catch (err: any) {
    console.error("Error deleting opportunity:", err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

export default router;
