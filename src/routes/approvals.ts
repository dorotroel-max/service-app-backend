import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

// Get pending registrations for admin approval
router.get("/registrations/pending", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT vr.id, vr.status, v.full_name, o.title, vr.registered_at 
       FROM volunteer_registrations vr
       JOIN volunteers v ON vr.volunteer_id = v.id
       JOIN opportunities o ON vr.opportunity_id = o.id
       WHERE vr.status = 'pending'
       ORDER BY vr.registered_at ASC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Approve a volunteer registration
router.post("/registrations/:registrationId/approve", requireAuth, async (req, res) => {
  try {
    const registrationId = req.params.registrationId;
    const { volunteer_id, opportunity_id } = req.body;

    const conn = await (await pool).getConnection();
    try {
      await conn.beginTransaction();

      // Update registration status
      await conn.query(
        "UPDATE volunteer_registrations SET status = 'approved' WHERE id = ?",
        [registrationId]
      );

      // Increment volunteers_registered
      await conn.query(
        "UPDATE opportunities SET volunteers_registered = volunteers_registered + 1 WHERE id = ?",
        [opportunity_id]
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

// Reject a volunteer registration
router.post("/registrations/:registrationId/reject", requireAuth, async (req, res) => {
  try {
    const registrationId = req.params.registrationId;

    await pool.query(
      "UPDATE volunteer_registrations SET status = 'rejected' WHERE id = ?",
      [registrationId]
    );

    res.json({ success: true });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Add volunteer to waitlist when opportunity is full
router.post("/waitlist/add", requireAuth, async (req, res) => {
  try {
    const { volunteer_id, opportunity_id } = req.body;
    if (!volunteer_id || !opportunity_id) return res.status(400).json({ error: "Required fields missing" });

    // Get current waitlist position
    const [pos] = await pool.query(
      "SELECT MAX(waitlist_position) as max_pos FROM volunteer_waitlist WHERE opportunity_id = ?",
      [opportunity_id]
    ) as any;
    const nextPosition = (pos[0]?.max_pos || 0) + 1;

    await pool.query(
      "INSERT INTO volunteer_waitlist (volunteer_id, opportunity_id, waitlist_position) VALUES (?, ?, ?)",
      [volunteer_id, opportunity_id, nextPosition]
    );

    res.status(201).json({ success: true, position: nextPosition });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Get waitlist for an opportunity
router.get("/waitlist/:opportunityId", async (req, res) => {
  try {
    const opportunityId = req.params.opportunityId;
    const [rows] = await pool.query(
      `SELECT w.id, w.volunteer_id, v.full_name, w.waitlist_position, w.added_at
       FROM volunteer_waitlist w
       JOIN volunteers v ON w.volunteer_id = v.id
       WHERE w.opportunity_id = ?
       ORDER BY w.waitlist_position ASC`,
      [opportunityId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get pending hours verifications
router.get("/hours/pending", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT hv.id, hv.status, h.*, v.full_name, o.title
       FROM hours_verification hv
       JOIN hours_logged h ON hv.hours_logged_id = h.id
       JOIN volunteers v ON h.volunteer_id = v.id
       JOIN opportunities o ON h.opportunity_id = o.id
       WHERE hv.status = 'pending'
       ORDER BY h.created_at ASC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Verify hours entry
router.post("/hours/:hoursId/verify", requireAuth, async (req, res) => {
  try {
    const hoursId = req.params.hoursId;
    const { comment } = req.body;

    const conn = await (await pool).getConnection();
    try {
      await conn.beginTransaction();

      // Update or create verification record
      const [[existing]] = await conn.query(
        "SELECT id FROM hours_verification WHERE hours_logged_id = ?",
        [hoursId]
      ) as any;

      if (existing) {
        await conn.query(
          "UPDATE hours_verification SET status = 'verified', verified_by = ?, verified_at = NOW(), comment = ? WHERE hours_logged_id = ?",
          [req.user?.username || "admin", comment || null, hoursId]
        );
      } else {
        await conn.query(
          "INSERT INTO hours_verification (hours_logged_id, status, verified_by, verified_at, comment) VALUES (?, 'verified', ?, NOW(), ?)",
          [hoursId, req.user?.username || "admin", comment || null]
        );
      }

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

// Reject hours entry
router.post("/hours/:hoursId/reject", requireAuth, async (req, res) => {
  try {
    const hoursId = req.params.hoursId;
    const { comment } = req.body;

    const conn = await (await pool).getConnection();
    try {
      await conn.beginTransaction();

      // Get the hours entry to reverse totals if needed
      const [[h]] = await conn.query("SELECT volunteer_id, hours FROM hours_logged WHERE id = ?", [hoursId]) as any;

      // Update or create verification record
      const [[existing]] = await conn.query(
        "SELECT id FROM hours_verification WHERE hours_logged_id = ?",
        [hoursId]
      ) as any;

      if (existing) {
        await conn.query(
          "UPDATE hours_verification SET status = 'rejected', verified_by = ?, verified_at = NOW(), comment = ? WHERE hours_logged_id = ?",
          [req.user?.username || "admin", comment || null, hoursId]
        );
      } else {
        await conn.query(
          "INSERT INTO hours_verification (hours_logged_id, status, verified_by, verified_at, comment) VALUES (?, 'rejected', ?, NOW(), ?)",
          [hoursId, req.user?.username || "admin", comment || null]
        );
      }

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

export default router;
