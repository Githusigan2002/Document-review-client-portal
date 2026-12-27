import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import SubmissionsPage from "./pages/SubmissionsPage";
import NewSubmissionPage from "./pages/NewSubmissionPage";
import SubmissionDetailPage from "./pages/SubmissionDetailPage";
import ReviewQueuePage from "./pages/ReviewQueuePage";

function AppLayout({ children }) {
  return (
    <div className="page-wrapper">
      <Navbar />
      <main>{children}</main>
    </div>
  );
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="center-screen">Loading...</div>;
  }
  return user ? <Navigate to="/dashboard" replace /> : children;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="center-screen">Loading...</div>;
  }
  return <Navigate to={user ? "/dashboard" : "/login"} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <DashboardPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/submissions"
            element={
              <ProtectedRoute allowedRoles={["CLIENT"]}>
                <AppLayout>
                  <SubmissionsPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/submissions/new"
            element={
              <ProtectedRoute allowedRoles={["CLIENT"]}>
                <AppLayout>
                  <NewSubmissionPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/submissions/:id"
            element={
              <ProtectedRoute allowedRoles={["CLIENT", "REVIEWER"]}>
                <AppLayout>
                  <SubmissionDetailPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/review-queue"
            element={
              <ProtectedRoute allowedRoles={["REVIEWER"]}>
                <AppLayout>
                  <ReviewQueuePage />
                </AppLayout>
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
