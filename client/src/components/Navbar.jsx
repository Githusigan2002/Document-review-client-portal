import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { FileCheck2, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) return null;

  const isClient = user.role === "CLIENT";

  const navLinkClass = ({ isActive }) =>
    isActive ? "nav-link active" : "nav-link";

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/dashboard" className="brand">
          <span className="brand-icon">
            <FileCheck2 size={18} />
          </span>
          <span>DocPortal</span>
        </Link>

        <nav className="nav-links">
          <NavLink to="/dashboard" className={navLinkClass}>
            Dashboard
          </NavLink>
          {isClient ? (
            <>
              <NavLink to="/submissions" end className={navLinkClass}>
                My Submissions
              </NavLink>
              <NavLink to="/submissions/new" className={navLinkClass}>
                New Submission
              </NavLink>
            </>
          ) : (
            <NavLink to="/review-queue" className={navLinkClass}>
              Review Queue
            </NavLink>
          )}
        </nav>

        <div className="nav-user">
          <div className="user-info">
            <p className="user-name">{user.name}</p>
            <p className="user-role">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="btn btn-secondary btn-sm"
          >
            <LogOut size={14} />
            Logout
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="mobile-menu-btn"
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {menuOpen && (
        <div className="mobile-menu">
          <div className="mobile-menu-links">
            <NavLink
              to="/dashboard"
              className={navLinkClass}
              onClick={() => setMenuOpen(false)}
            >
              Dashboard
            </NavLink>
            {isClient ? (
              <>
                <NavLink
                  to="/submissions"
                  end
                  className={navLinkClass}
                  onClick={() => setMenuOpen(false)}
                >
                  My Submissions
                </NavLink>
                <NavLink
                  to="/submissions/new"
                  className={navLinkClass}
                  onClick={() => setMenuOpen(false)}
                >
                  New Submission
                </NavLink>
              </>
            ) : (
              <NavLink
                to="/review-queue"
                className={navLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                Review Queue
              </NavLink>
            )}
          </div>
          <div className="mobile-menu-footer">
            <div>
              <p className="user-name">{user.name}</p>
              <p className="user-role">{user.role}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-secondary btn-sm"
            >
              <LogOut size={14} />
              Logout
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
