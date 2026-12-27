const express = require("express");
const helmet = require("helmet");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const submissionRoutes = require("./routes/submissionRoutes");
const reviewerRoutes = require("./routes/reviewerRoutes");
const downloadRoutes = require("./routes/downloadRoutes");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");
const { sendSuccess } = require("./utils/response");

const app = express();

app.use(helmet());

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    exposedHeaders: [
      "Content-Disposition",
      "X-Document-Version",
      "X-Document-Checksum-Sha256",
    ],
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

app.disable("x-powered-by");

app.get("/api/health", (req, res) => {
  return sendSuccess(res, 200, "API is running", {
    service: "Document Review and Client Portal API",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api", reviewerRoutes);
app.use("/api", downloadRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
