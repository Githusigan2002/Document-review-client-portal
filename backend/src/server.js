require("dotenv").config();
const app = require("./app");
const pool = require("./config/db");
const { ensureUploadDir } = require("./services/fileService");

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  if (!process.env.JWT_SECRET) {
    console.error("[FATAL] JWT_SECRET environment variable is required.");
    process.exit(1);
  }

  await ensureUploadDir();

  const connection = await pool.getConnection();
  try {
    await connection.ping();
    console.log(
      `[DB] Connected to MySQL database "${process.env.DB_NAME || "document_review_portal"}"`
    );
  } finally {
    connection.release();
  }

  const server = app.listen(PORT, () => {
    console.log(`[SERVER] Listening on http://localhost:${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[SERVER] Received ${signal}. Closing gracefully...`);
    server.close(async () => {
      try {
        await pool.end();
        console.log("[DB] Pool closed.");
      } catch (err) {
        console.error("[DB] Error closing pool:", err.message);
      }
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((err) => {
  console.error("[FATAL] Failed to start server:", err.message);
  process.exit(1);
});
