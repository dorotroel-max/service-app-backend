import { pool } from "./db";

export async function ensureTables() {
  // Create users table first (it's referenced by other tables)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(120) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      email VARCHAR(120),
      role VARCHAR(30) DEFAULT 'volunteer',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS skill_categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL UNIQUE,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS opportunities (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      category_id INT,
      location VARCHAR(255),
      date_needed DATETIME,
      volunteers_needed INT DEFAULT 1,
      volunteers_registered INT DEFAULT 0,
      status ENUM('open','closed','completed') DEFAULT 'open',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES skill_categories(id) ON DELETE SET NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS volunteers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      full_name VARCHAR(255),
      phone VARCHAR(20),
      address TEXT,
      total_hours INT DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS volunteer_registrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      volunteer_id INT NOT NULL,
      opportunity_id INT NOT NULL,
        status ENUM('registered','completed','cancelled','pending','approved','rejected') DEFAULT 'registered',
      hours_contributed INT DEFAULT 0,
      registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
      FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
      UNIQUE KEY unique_registration (volunteer_id, opportunity_id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS volunteer_waitlist (
      id INT AUTO_INCREMENT PRIMARY KEY,
      volunteer_id INT NOT NULL,
      opportunity_id INT NOT NULL,
      waitlist_position INT,
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
      FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
      UNIQUE KEY unique_waitlist (volunteer_id, opportunity_id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS hours_verification (
      id INT AUTO_INCREMENT PRIMARY KEY,
      hours_logged_id INT NOT NULL,
      status ENUM('pending','verified','rejected') DEFAULT 'pending',
      verified_by VARCHAR(120),
      comment TEXT,
      verified_at DATETIME,
      FOREIGN KEY (hours_logged_id) REFERENCES hours_logged(id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      message TEXT,
      type VARCHAR(50),
      related_id INT,
      read_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS volunteer_skills (
      id INT AUTO_INCREMENT PRIMARY KEY,
      volunteer_id INT NOT NULL,
      skill_category_id INT NOT NULL,
      proficiency_level ENUM('beginner','intermediate','advanced') DEFAULT 'beginner',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_category_id) REFERENCES skill_categories(id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS hours_logged (
      id INT AUTO_INCREMENT PRIMARY KEY,
      volunteer_id INT NOT NULL,
      opportunity_id INT NOT NULL,
      hours INT NOT NULL,
      date_logged DATE,
      note VARCHAR(500),
      logged_by VARCHAR(120),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
      FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
    )
  `);

  // create default admin if not exists
  const [rows] = await pool.query("SELECT id FROM users WHERE username = 'admin'");
  if ((rows as any[]).length === 0) {
    const bcrypt = require('bcrypt');
    const hash = await bcrypt.hash('admin123', 10);
    await pool.query("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)", ['admin', hash, 'admin']);
    console.log("Default admin user created: username=admin password=admin123");
  }
}
