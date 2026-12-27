const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const ApiError = require("../utils/ApiError");

const BCRYPT_SALT_ROUNDS = 10;

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function signToken(user) {
  if (!process.env.JWT_SECRET) {
    console.error("[CONFIG_ERROR] JWT_SECRET is not defined");
    throw new ApiError(500, "Server configuration error");
  }

  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

async function emailExistsInEitherTable(connection, email) {
  const [clientRows] = await connection.execute(
    "SELECT id FROM clients WHERE email = ? LIMIT 1",
    [email]
  );
  if (clientRows.length > 0) return true;

  const [reviewerRows] = await connection.execute(
    "SELECT id FROM reviewers WHERE email = ? LIMIT 1",
    [email]
  );
  return reviewerRows.length > 0;
}

async function registerClient({ name, email, password }) {
  const normalizedName = String(name || "").trim();
  const normalizedEmail = normalizeEmail(email);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const exists = await emailExistsInEitherTable(connection, normalizedEmail);
    if (exists) {
      await connection.rollback();
      throw new ApiError(409, "An account with this email already exists");
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const clientId = crypto.randomUUID();

    await connection.execute(
      `INSERT INTO clients (id, name, email, password)
       VALUES (?, ?, ?, ?)`,
      [clientId, normalizedName, normalizedEmail, hashedPassword]
    );

    await connection.commit();

    return {
      id: clientId,
      name: normalizedName,
      email: normalizedEmail,
      role: "CLIENT",
    };
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
    }
    if (err && err.code === "ER_DUP_ENTRY") {
      throw new ApiError(409, "An account with this email already exists");
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function loginUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);

  let account = null;
  let role = null;

  const [clientRows] = await pool.execute(
    "SELECT id, name, email, password FROM clients WHERE email = ? LIMIT 1",
    [normalizedEmail]
  );

  if (clientRows.length > 0) {
    account = clientRows[0];
    role = "CLIENT";
  } else {
    const [reviewerRows] = await pool.execute(
      "SELECT id, name, email, password FROM reviewers WHERE email = ? LIMIT 1",
      [normalizedEmail]
    );
    if (reviewerRows.length > 0) {
      account = reviewerRows[0];
      role = "REVIEWER";
    }
  }

  if (!account) {
    throw new ApiError(401, "Invalid email or password");
  }

  const isMatch = await bcrypt.compare(password, account.password);
  if (!isMatch) {
    throw new ApiError(401, "Invalid email or password");
  }

  const safeUser = {
    id: account.id,
    name: account.name,
    email: account.email,
    role,
  };

  const token = signToken(safeUser);

  return {
    token,
    user: safeUser,
  };
}

module.exports = {
  normalizeEmail,
  registerClient,
  loginUser,
};
