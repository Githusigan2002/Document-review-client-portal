const authService = require("../services/authService");
const { sendSuccess } = require("../utils/response");

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const user = await authService.registerClient({ name, email, password });

    return sendSuccess(res, 201, "Client registered successfully", { user });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const result = await authService.loginUser({ email, password });

    return sendSuccess(res, 200, "Login successful", result);
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return sendSuccess(res, 200, "Authenticated user retrieved", {
    user: req.user,
  });
}

module.exports = {
  register,
  login,
  me,
};
