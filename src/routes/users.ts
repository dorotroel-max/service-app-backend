import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

// Get current user/volunteer info
router.get("/me", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const [userRows] = await pool.query(
      "SELECT id, username, role FROM users WHERE id = ?",
      [userId]
    );
    const user = (userRows as any[])[0];
    if (!user) return res.status(404).json({ error: "User not found" });

    const [volRows] = await pool.query(
      "SELECT id, full_name, phone, address, total_hours FROM volunteers WHERE user_id = ?",
      [userId]
    );
    const volunteer = (volRows as any[])[0] || { full_name: "", phone: "", address: "", total_hours: 0 };

    res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      full_name: volunteer.full_name,
      phone: volunteer.phone,
      address: volunteer.address,
      total_hours: volunteer.total_hours
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Update current user/volunteer info
router.put("/me", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const { full_name, phone, address } = req.body;

    // Get or create volunteer record
    const [volRows] = await pool.query(
      "SELECT id FROM volunteers WHERE user_id = ?",
      [userId]
    );
    let volunteerId = (volRows as any[])[0]?.id;

    if (!volunteerId) {
      const [result] = await pool.query(
        "INSERT INTO volunteers (user_id, full_name, phone, address) VALUES (?, ?, ?, ?)",
        [userId, full_name || null, phone || null, address || null]
      );
      volunteerId = (result as any).insertId;
    } else {
      await pool.query(
        "UPDATE volunteers SET full_name = ?, phone = ?, address = ? WHERE user_id = ?",
        [full_name || null, phone || null, address || null, userId]
      );
    }

    const [userRows] = await pool.query(
      "SELECT id, username, role FROM users WHERE id = ?",
      [userId]
    );
    const user = (userRows as any[])[0];

    const [volInfoRows] = await pool.query(
      "SELECT full_name, phone, address, total_hours FROM volunteers WHERE user_id = ?",
      [userId]
    );
    const volunteer = (volInfoRows as any[])[0];

    res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      full_name: volunteer.full_name,
      phone: volunteer.phone,
      address: volunteer.address,
      total_hours: volunteer.total_hours
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get volunteer skills
router.get("/me/skills", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const [rows] = await pool.query(
      `SELECT vs.id, sc.id as skill_id, sc.name, vs.proficiency_level 
       FROM volunteer_skills vs 
       JOIN skill_categories sc ON vs.skill_category_id = sc.id
       JOIN volunteers v ON vs.volunteer_id = v.id
       WHERE v.user_id = ?`,
      [userId]
    );

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Add skill to volunteer
router.post("/me/skills", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const { skill_category_id } = req.body;
    if (!skill_category_id) return res.status(400).json({ error: "skill_category_id required" });

    const [volRows] = await pool.query(
      "SELECT id FROM volunteers WHERE user_id = ?",
      [userId]
    );
    const volunteerId = (volRows as any[])[0]?.id;

    if (!volunteerId) return res.status(400).json({ error: "Volunteer profile not found" });

    await pool.query(
      "INSERT INTO volunteer_skills (volunteer_id, skill_category_id) VALUES (?, ?)",
      [volunteerId, skill_category_id]
    );

    res.status(201).json({ success: true });
  } catch (err: any) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: "Skill already added" });
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Remove skill from volunteer
router.delete("/me/skills/:skillId", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    const skillId = req.params.skillId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const [volRows] = await pool.query(
      "SELECT id FROM volunteers WHERE user_id = ?",
      [userId]
    );
    const volunteerId = (volRows as any[])[0]?.id;

    if (!volunteerId) return res.status(400).json({ error: "Volunteer profile not found" });

    await pool.query(
      "DELETE FROM volunteer_skills WHERE id = ? AND volunteer_id = ?",
      [skillId, volunteerId]
    );

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
