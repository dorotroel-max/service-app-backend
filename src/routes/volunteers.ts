import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

// Get all volunteers
router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT v.*, u.username FROM volunteers v JOIN users u ON v.user_id = u.id ORDER BY v.full_name"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get volunteer by ID with skills
router.get("/:id", async (req, res) => {
  try {
    const volunteerId = req.params.id;
    const [volRows] = await pool.query(
      "SELECT v.*, u.username FROM volunteers v JOIN users u ON v.user_id = u.id WHERE v.id = ?",
      [volunteerId]
    );
    const volunteer = (volRows as any[])[0];
    if (!volunteer) return res.status(404).json({ error: "Not found" });

    const [skillRows] = await pool.query(
      `SELECT vs.id, sc.id as skill_id, sc.name, vs.proficiency_level 
       FROM volunteer_skills vs 
       JOIN skill_categories sc ON vs.skill_category_id = sc.id
       WHERE vs.volunteer_id = ?`,
      [volunteerId]
    );

    res.json({ ...volunteer, skills: skillRows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get volunteer opportunities (registered for)
router.get("/:id/opportunities", async (req, res) => {
  try {
    const volunteerId = req.params.id;
    const [rows] = await pool.query(
      `SELECT vr.id, vr.status, vr.hours_contributed, o.id as opportunity_id, o.title, o.location, o.date_needed, o.status as opp_status
       FROM volunteer_registrations vr
       JOIN opportunities o ON vr.opportunity_id = o.id
       WHERE vr.volunteer_id = ?
       ORDER BY o.date_needed DESC`,
      [volunteerId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Register volunteer for opportunity
router.post("/:id/register", requireAuth, async (req, res) => {
  try {
    const volunteerId = req.params.id;
    const { opportunity_id } = req.body;
    if (!opportunity_id) return res.status(400).json({ error: "opportunity_id required" });

    const conn = await (await pool).getConnection();
    try {
      await conn.beginTransaction();

      // Check if already registered
      const [[existing]] = await conn.query(
        "SELECT id FROM volunteer_registrations WHERE volunteer_id = ? AND opportunity_id = ?",
        [volunteerId, opportunity_id]
      ) as any;
      
      if (existing) {
        await conn.rollback();
        return res.status(400).json({ error: "Already registered for this opportunity" });
      }

      const [[opp]] = await conn.query(
        "SELECT volunteers_needed, volunteers_registered FROM opportunities WHERE id = ?",
        [opportunity_id]
      ) as any;

      if (!opp) {
        await conn.rollback();
        return res.status(404).json({ error: "Opportunity not found" });
      }

      if (opp.volunteers_registered >= opp.volunteers_needed) {
        await conn.rollback();
        return res.status(400).json({ error: "Opportunity is full" });
      }

      await conn.query(
        "INSERT INTO volunteer_registrations (volunteer_id, opportunity_id) VALUES (?, ?)",
        [volunteerId, opportunity_id]
      );

      await conn.query(
        "UPDATE opportunities SET volunteers_registered = volunteers_registered + 1 WHERE id = ?",
        [opportunity_id]
      );

      await conn.commit();
      res.status(201).json({ success: true });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Unregister volunteer from opportunity
router.delete("/:id/register/:registrationId", requireAuth, async (req, res) => {
  try {
    const volunteerId = req.params.id;
    const registrationId = req.params.registrationId;

    const conn = await (await pool).getConnection();
    try {
      await conn.beginTransaction();

      const [[reg]] = await conn.query(
        "SELECT opportunity_id FROM volunteer_registrations WHERE id = ? AND volunteer_id = ?",
        [registrationId, volunteerId]
      ) as any;

      if (!reg) {
        await conn.rollback();
        return res.status(404).json({ error: "Registration not found" });
      }

      await conn.query(
        "DELETE FROM volunteer_registrations WHERE id = ?",
        [registrationId]
      );

      await conn.query(
        "UPDATE opportunities SET volunteers_registered = volunteers_registered - 1 WHERE id = ?",
        [reg.opportunity_id]
      );

      await conn.commit();
      res.json({ success: true });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Get volunteer's hours logged
router.get("/:id/hours", async (req, res) => {
  try {
    const volunteerId = req.params.id;
    const [rows] = await pool.query(
      `SELECT h.*, o.title as opportunity_title FROM hours_logged h
       JOIN opportunities o ON h.opportunity_id = o.id
       WHERE h.volunteer_id = ?
       ORDER BY h.date_logged DESC`,
      [volunteerId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
