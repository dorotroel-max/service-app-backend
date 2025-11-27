import { Router } from "express";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

// Export volunteers as CSV
router.get("/volunteers/csv", requireAuth, async (req, res) => {
  try {
    const [volunteers] = await pool.query(
      `SELECT v.id, v.full_name, v.phone, v.address, v.total_hours, u.username, u.email
       FROM volunteers v
       JOIN users u ON v.user_id = u.id
       ORDER BY v.full_name`
    );

    let csv = "ID,Full Name,Phone,Address,Total Hours,Username,Email\n";
    (volunteers as any[]).forEach(v => {
      csv += `${v.id},"${v.full_name || ""}","${v.phone || ""}","${(v.address || "").replace(/"/g, '""')}",${v.total_hours},"${v.username}","${v.email || ""}"\n`;
    });

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=volunteers.csv");
    res.send(csv);
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Export opportunities as CSV
router.get("/opportunities/csv", requireAuth, async (req, res) => {
  try {
    const [opportunities] = await pool.query(
      `SELECT o.id, o.title, o.description, o.location, o.date_needed, 
              o.volunteers_needed, o.volunteers_registered, o.status, c.name as category
       FROM opportunities o
       LEFT JOIN skill_categories c ON o.category_id = c.id
       ORDER BY o.date_needed`
    );

    let csv = "ID,Title,Description,Location,Date,Needed,Registered,Status,Skill Category\n";
    (opportunities as any[]).forEach(o => {
      csv += `${o.id},"${(o.title || "").replace(/"/g, '""')}","${(o.description || "").replace(/"/g, '""')}","${o.location || ""}","${o.date_needed || ""}",${o.volunteers_needed},${o.volunteers_registered},"${o.status}","${o.category || ""}"\n`;
    });

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=opportunities.csv");
    res.send(csv);
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Export hours logged as CSV
router.get("/hours/csv", requireAuth, async (req, res) => {
  try {
    const [hours] = await pool.query(
      `SELECT h.id, v.full_name, o.title, h.hours, h.date_logged, h.note, h.logged_by, h.created_at
       FROM hours_logged h
       JOIN volunteers v ON h.volunteer_id = v.id
       JOIN opportunities o ON h.opportunity_id = o.id
       ORDER BY h.created_at DESC`
    );

    let csv = "ID,Volunteer,Opportunity,Hours,Date,Note,Logged By,Created\n";
    (hours as any[]).forEach(h => {
      csv += `${h.id},"${h.full_name || ""}","${(h.title || "").replace(/"/g, '""')}",${h.hours},"${h.date_logged || ""}","${(h.note || "").replace(/"/g, '""')}","${h.logged_by || ""}","${h.created_at || ""}"\n`;
    });

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=hours_logged.csv");
    res.send(csv);
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Get monthly report
router.get("/monthly", requireAuth, async (req, res) => {
  try {
    const month = req.query.month || new Date().getMonth() + 1;
    const year = req.query.year || new Date().getFullYear();

    const [[stats]] = await pool.query(
      `SELECT 
        COUNT(DISTINCT h.volunteer_id) as volunteer_count,
        SUM(h.hours) as total_hours,
        COUNT(DISTINCT h.opportunity_id) as opportunity_count
       FROM hours_logged h
       WHERE MONTH(h.date_logged) = ? AND YEAR(h.date_logged) = ?`,
      [month, year]
    ) as any;

    const [topVolunteers] = await pool.query(
      `SELECT v.full_name, SUM(h.hours) as hours
       FROM hours_logged h
       JOIN volunteers v ON h.volunteer_id = v.id
       WHERE MONTH(h.date_logged) = ? AND YEAR(h.date_logged) = ?
       GROUP BY h.volunteer_id
       ORDER BY hours DESC
       LIMIT 10`,
      [month, year]
    );

    res.json({
      month,
      year,
      stats,
      topVolunteers
    });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Get quarterly report
router.get("/quarterly", requireAuth, async (req, res) => {
  try {
    const quarter = req.query.quarter || Math.ceil((new Date().getMonth() + 1) / 3);
    const year = req.query.year || new Date().getFullYear();

    const startMonth = (parseInt(quarter as string) - 1) * 3 + 1;
    const endMonth = startMonth + 2;

    const [[stats]] = await pool.query(
      `SELECT 
        COUNT(DISTINCT h.volunteer_id) as volunteer_count,
        SUM(h.hours) as total_hours,
        COUNT(DISTINCT h.opportunity_id) as opportunity_count,
        COUNT(DISTINCT v.id) as active_volunteers
       FROM hours_logged h
       JOIN volunteers v ON h.volunteer_id = v.id
       WHERE MONTH(h.date_logged) BETWEEN ? AND ? AND YEAR(h.date_logged) = ?`,
      [startMonth, endMonth, year]
    ) as any;

    const [opportunities] = await pool.query(
      `SELECT o.title, COUNT(DISTINCT vr.volunteer_id) as volunteers, o.status
       FROM opportunities o
       LEFT JOIN volunteer_registrations vr ON o.id = vr.opportunity_id
       WHERE MONTH(o.created_at) BETWEEN ? AND ? AND YEAR(o.created_at) = ?
       GROUP BY o.id
       ORDER BY volunteers DESC
       LIMIT 10`,
      [startMonth, endMonth, year]
    );

    res.json({
      quarter,
      year,
      stats,
      topOpportunities: opportunities
    });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

// Generate volunteer certificate (text format for now)
router.get("/certificate/:volunteerId", requireAuth, async (req, res) => {
  try {
    const volunteerId = req.params.volunteerId;
    const [[volunteer]] = await pool.query(
      "SELECT full_name, total_hours FROM volunteers WHERE id = ?",
      [volunteerId]
    ) as any;

    if (!volunteer) return res.status(404).json({ error: "Volunteer not found" });

    const cert = `
CERTIFICATE OF VOLUNTEER SERVICE

This is to certify that ${volunteer.full_name}
has successfully contributed ${volunteer.total_hours} hours
of dedicated volunteer service to our community.

Date: ${new Date().toLocaleDateString()}

We appreciate your commitment and service!
    `.trim();

    res.setHeader("Content-Type", "text/plain");
    res.setHeader("Content-Disposition", `attachment; filename=certificate_${volunteerId}.txt`);
    res.send(cert);
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

export default router;
