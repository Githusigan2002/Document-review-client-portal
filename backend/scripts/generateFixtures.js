const fs = require("fs");
const path = require("path");

const FIXTURES_DIR = path.resolve(__dirname, "..", "fixtures");
const CLIENT1_DIR = path.join(FIXTURES_DIR, "client1");
const CLIENT2_DIR = path.join(FIXTURES_DIR, "client2");

function makeValidPdf(label) {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\n% ${label}\ntrailer << /Root 1 0 R >>\n%%EOF\n`,
    "latin1"
  );
}

function makeTextFile(sizeBytes, header) {
  const buf = Buffer.alloc(sizeBytes, "A");
  Buffer.from(header, "utf8").copy(buf, 0);
  return buf;
}

function generateFixtures() {
  fs.mkdirSync(CLIENT1_DIR, { recursive: true });
  fs.mkdirSync(CLIENT2_DIR, { recursive: true });

  fs.writeFileSync(
    path.join(CLIENT1_DIR, "report.pdf"),
    makeValidPdf("Client 1 synthetic PDF v1")
  );
  fs.writeFileSync(
    path.join(CLIENT2_DIR, "report.pdf"),
    makeValidPdf("Client 2 synthetic PDF (same filename, different content)")
  );

  fs.writeFileSync(
    path.join(CLIENT1_DIR, "report-v2.pdf"),
    makeValidPdf("Client 1 corrected PDF v2 (signature block added)")
  );

  fs.writeFileSync(
    path.join(CLIENT1_DIR, "notes.txt"),
    "SE-11 synthetic plain text document for verification.\n",
    "utf8"
  );

  const EXACT_5MB = 5 * 1024 * 1024;
  fs.writeFileSync(
    path.join(FIXTURES_DIR, "exact-5mb.txt"),
    makeTextFile(EXACT_5MB, "SE-11 exact 5 MB boundary file (5242880 bytes)\n")
  );

  fs.writeFileSync(
    path.join(FIXTURES_DIR, "oversized-5mb-plus-1.txt"),
    makeTextFile(EXACT_5MB + 1, "SE-11 oversized file (5242881 bytes)\n")
  );

  fs.writeFileSync(
    path.join(FIXTURES_DIR, "wrong-extension.sh"),
    "#!/bin/sh\necho 'disallowed file type'\n",
    "utf8"
  );

  fs.writeFileSync(
    path.join(FIXTURES_DIR, "fake-content.pdf"),
    "This file has a .pdf extension but invalid PDF content.\n",
    "utf8"
  );

  console.log(`[DONE] Generated synthetic SE-11 fixtures in: ${FIXTURES_DIR}`);
  console.log("  - client1/report.pdf (valid PDF)");
  console.log("  - client1/report-v2.pdf (valid PDF v2)");
  console.log("  - client1/notes.txt (valid TXT)");
  console.log("  - client2/report.pdf (valid PDF, identical filename to client1)");
  console.log("  - exact-5mb.txt (5,242,880 bytes - accepted)");
  console.log("  - oversized-5mb-plus-1.txt (5,242,881 bytes - rejected 413)");
  console.log("  - wrong-extension.sh (disallowed - rejected 400)");
  console.log("  - fake-content.pdf (invalid content - rejected 400)");
}

generateFixtures();
