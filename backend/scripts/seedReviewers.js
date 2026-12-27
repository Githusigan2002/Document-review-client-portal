require("dotenv").config();
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const pool = require("../src/config/db");

const SEED_REVIEWERS = [
  {
    name: "Reviewer1",
    email: "reviewer1@gmail.com",
    password: "Password@123",
  },
  {
    name: "Reviewer2",
    email: "reviewer2@gmail.com",
    password: "Password@123",
  },
];

async function seedReviewers() {
  const connection = await pool.getConnection();
  try {
    let created = 0;
    let skipped = 0;

    for (const reviewer of SEED_REVIEWERS) {
      const email = reviewer.email.trim().toLowerCase();

      const [existingReviewer] = await connection.execute(
        "SELECT id FROM reviewers WHERE email = ? LIMIT 1",
        [email]
      );
      if (existingReviewer.length > 0) {
        console.log(`[SKIP] Reviewer already exists: ${email}`);
        skipped++;
        continue;
      }

      const [existingClient] = await connection.execute(
        "SELECT id FROM clients WHERE email = ? LIMIT 1",
        [email]
      );
      if (existingClient.length > 0) {
        console.log(`[SKIP] Email already registered as client: ${email}`);
        skipped++;
        continue;
      }

      const id = crypto.randomUUID();
      const hashedPassword = await bcrypt.hash(reviewer.password, 10);

      await connection.execute(
        `INSERT INTO reviewers (id, name, email, password)
         VALUES (?, ?, ?, ?)`,
        [id, reviewer.name, email, hashedPassword]
      );

      console.log(`[CREATED] Reviewer: ${reviewer.name} <${email}> (id=${id})`);
      created++;
    }

    console.log(`[DONE] Seed complete. Created: ${created}, Skipped: ${skipped}`);
  } finally {
    connection.release();
    await pool.end();
  }
}

seedReviewers().catch((err) => {
  console.error("[ERROR] Reviewer seed failed:", err.message);
  process.exit(1);
});
