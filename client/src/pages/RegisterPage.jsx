import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileCheck2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setFieldErrors([]);
    setSuccess("");
    setSubmitting(true);

    try {
      await register(name, email, password);
      setSuccess("Account created successfully! Redirecting to sign in...");
      setName("");
      setEmail("");
      setPassword("");
      setTimeout(() => navigate("/login"), 1200);
    } catch (err) {
      const data = err.response?.data;
      setError(data?.message || "Registration failed. Please try again.");
      setFieldErrors(Array.isArray(data?.errors) ? data.errors : []);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-icon">
            <FileCheck2 size={22} />
          </div>
          <h1>Create Client Account</h1>
          <p>Register to submit documents for review. Reviewer accounts are pre-seeded.</p>
        </div>

        {error && (
          <div role="alert" className="alert alert-error">
            <p className="text-strong">{error}</p>
            {fieldErrors.length > 0 && (
              <ul className="alert-list">
                {fieldErrors.map((item, idx) => (
                  <li key={idx}>
                    {item.field}: {item.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {success && <div className="alert alert-success">{success}</div>}

        <form onSubmit={handleSubmit} className="form">
          <div className="form-group">
            <label htmlFor="register-name">Full name</label>
            <input
              id="register-name"
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Doe"
              minLength={2}
              maxLength={100}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="register-email">Email address</label>
            <input
              id="register-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={150}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="register-password">Password</label>
            <input
              id="register-password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              minLength={8}
              maxLength={128}
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary btn-block"
          >
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
