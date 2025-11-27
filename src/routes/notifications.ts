import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

// Create notification
router.post("/", requireAuth, async (req, res) => {
  try {
    const { user_id, title, message, type, related_id } = req.body;
    if (!user_id || !title || !message || !type) return res.status(400).json({ error: "Required fields missing" });

    await pool.query(
      "INSERT INTO notifications (user_id, title, message, type, related_id) VALUES (?, ?, ?, ?, ?)",
      [user_id, title, message, type, related_id || null]
    );

    res.status(201).json({ success: true });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Get user notifications
router.get("/user/:userId", requireAuth, async (req, res) => {
  try {
    const userId = req.params.userId;
    const [rows] = await pool.query(
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
      [userId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Mark notification as read
router.put("/:id/read", requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await pool.query(
      "UPDATE notifications SET read_at = NOW() WHERE id = ?",
      [id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
