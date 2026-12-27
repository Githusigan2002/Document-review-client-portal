import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileCheck2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setFieldErrors([]);
    setSubmitting(true);

    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      const data = err.response?.data;
      setError(data?.message || "Login failed. Please try again.");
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
          <h1>Sign in to DocPortal</h1>
          <p>Access your client submissions or reviewer queue</p>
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

        <form onSubmit={handleSubmit} className="form">
          <div className="form-group">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary btn-block"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="auth-footer">
          New client? <Link to="/register">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
