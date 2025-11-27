import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

// list all hours logged (filterable)
router.get("/", async (req, res) => {
  const [rows] = await pool.query("SELECT h.*, v.full_name as volunteer_name, o.title as opportunity_title FROM hours_logged h JOIN volunteers v ON h.volunteer_id = v.id JOIN opportunities o ON h.opportunity_id = o.id ORDER BY h.created_at DESC");
  res.json(rows);
});

router.get("/opportunity/:opportunityId", async (req, res) => {
  const opportunityId = req.params.opportunityId;
  const [rows] = await pool.query("SELECT * FROM hours_logged WHERE opportunity_id = ? ORDER BY created_at DESC", [opportunityId]);
  res.json(rows);
});

router.get("/volunteer/:volunteerId", async (req, res) => {
  const volunteerId = req.params.volunteerId;
  const [rows] = await pool.query("SELECT * FROM hours_logged WHERE volunteer_id = ? ORDER BY created_at DESC", [volunteerId]);
  res.json(rows);
});

// register volunteer for opportunity
router.post("/register/:opportunityId", requireAuth, async (req, res) => {
  const opportunityId = parseInt(req.params.opportunityId);
  const { volunteer_id } = req.body;
  if (!opportunityId || !volunteer_id) return res.status(400).json({ error: "opportunityId and volunteer_id required" });

  const conn = await (await pool).getConnection();
  try {
    await conn.beginTransaction();
    const [[opp]] = await conn.query("SELECT volunteers_needed, volunteers_registered FROM opportunities WHERE id = ?", [opportunityId]) as any;
    if (!opp) { await conn.rollback(); return res.status(404).json({ error: "Opportunity not found" }); }
    if (opp.volunteers_registered >= opp.volunteers_needed) { await conn.rollback(); return res.status(400).json({ error: "Opportunity is full" }); }
    
    await conn.query("INSERT INTO volunteer_registrations (volunteer_id, opportunity_id) VALUES (?, ?)", [volunteer_id, opportunityId]);
    await conn.query("UPDATE opportunities SET volunteers_registered = volunteers_registered + 1 WHERE id = ?", [opportunityId]);
    await conn.commit();
    res.status(201).json({ success: true });
  } catch (err: any) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: "Already registered" });
    console.error(err);
    res.status(500).json({ error: "Server error" });
  } finally {
    conn.release();
  }
});

// log hours for volunteer at opportunity
router.post("/log/:opportunityId", requireAuth, async (req, res) => {
  const opportunityId = parseInt(req.params.opportunityId);
  const { volunteer_id, hours, note, date_logged } = req.body;
  if (!opportunityId || !volunteer_id || !hours) return res.status(400).json({ error: "opportunityId, volunteer_id and hours required" });
  const hrs = parseInt(hours);
  if (isNaN(hrs) || hrs <= 0) return res.status(400).json({ error: "hours must be positive integer" });

  const conn = await (await pool).getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("INSERT INTO hours_logged (volunteer_id, opportunity_id, hours, date_logged, note, logged_by) VALUES (?, ?, ?, ?, ?, ?)", [volunteer_id, opportunityId, hrs, date_logged || new Date().toISOString().split('T')[0], note || null, req.user?.username || null]);
    await conn.query("UPDATE volunteers SET total_hours = total_hours + ? WHERE id = ?", [hrs, volunteer_id]);
    await conn.query("UPDATE volunteer_registrations SET hours_contributed = hours_contributed + ? WHERE volunteer_id = ? AND opportunity_id = ?", [hrs, volunteer_id, opportunityId]);
    await conn.commit();
    res.status(201).json({ success: true });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Server error" });
  } finally {
    conn.release();
  }
});

export default router;
