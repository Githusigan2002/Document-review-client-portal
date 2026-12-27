require("dotenv").config();
const pool = require("../src/config/db");
const { listStoredKeys, deleteStoredFile } = require("../src/services/fileService");

async function cleanupOrphans() {
  const shouldDelete = process.argv.includes("--delete");

  try {
    const diskKeys = await listStoredKeys();
    const [rows] = await pool.execute("SELECT storage_key FROM document_versions");
    const dbKeys = new Set(rows.map((r) => r.storage_key));

    const orphans = diskKeys.filter((key) => !dbKeys.has(key));
    const missingFromDisk = [...dbKeys].filter((key) => !diskKeys.includes(key));

    console.log(`[ORPHAN_SCAN] Files on disk: ${diskKeys.length}`);
    console.log(`[ORPHAN_SCAN] Records in DB: ${dbKeys.size}`);
    console.log(`[ORPHAN_SCAN] Orphaned files (disk only): ${orphans.length}`);
    console.log(`[ORPHAN_SCAN] Missing files (DB only): ${missingFromDisk.length}`);

    if (orphans.length > 0 && !shouldDelete) {
      console.log("[DRY_RUN] Re-run with --delete to remove orphaned files.");
      for (const key of orphans) {
        console.log(`  - orphan: ${key}`);
      }
    }

    if (orphans.length > 0 && shouldDelete) {
      let deleted = 0;
      for (const key of orphans) {
        const res = await deleteStoredFile(key, "orphan_reconciliation");
        if (res.deleted) {
          console.log(`  [DELETED] ${key}`);
          deleted++;
        }
      }
      console.log(`[DONE] Deleted ${deleted}/${orphans.length} orphaned files.`);
    }

    if (missingFromDisk.length > 0) {
      console.warn("[WARNING] Database records missing corresponding files on disk:");
      for (const key of missingFromDisk) {
        console.warn(`  - missing: ${key}`);
      }
    }
  } finally {
    await pool.end();
  }
}

cleanupOrphans().catch((err) => {
  console.error("[ERROR] Orphan cleanup failed:", err.message);
  process.exit(1);
});
