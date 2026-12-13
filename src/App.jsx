import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { evaluateProtectedRoute, evaluateAdminTabRoute } from './utils/routeGuard';
import Navbar from './components/Navbar';
import RankingsMarquee from './components/RankingsMarquee';
import Footer from './components/Footer';
import Home from './pages/Home';
import About from './pages/About';
import Courses from './pages/Courses';
import CourseDetails from './pages/CourseDetails';
import Technology from './pages/Technology';
import Management from './pages/Management';
import Personality from './pages/Personality';
import Gallery from './pages/Gallery';
import CorporateTraining from './pages/CorporateTraining';
import CorporateTestimonials from './pages/CorporateTestimonials';
// Preserved for future enrollment & payment integration; checkout routes temporarily redirect to /courses
// import Register from './pages/Register';
import Login from './pages/Login';
import Profile from './pages/Profile';
import StudentLogin from './pages/StudentLogin';
import FacultyLogin from './pages/FacultyLogin';
import AdminLogin from './pages/AdminLogin';
import Contact from './pages/Contact';
import Dashboard from './pages/Dashboard';

// Scroll to top on route navigation
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

function AuthServiceUnavailableCard({ onRetry }) {
  return (
    <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div style={{ textAlign: 'center', maxWidth: '480px' }}>
        <h2>Authentication Service Unavailable</h2>
        <p style={{ color: '#64748B', marginBottom: '1.25rem' }}>
          Unable to verify your session with the backend server. Please check your connection and try again.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Retry Session Check
        </button>
      </div>
    </div>
  );
}

// Fail-closed route guard backed by AuthContext (never localStorage)
function ProtectedRoute({ children, requiredRole = null }) {
  const { isAuthenticated, isInitializing, isUnavailable, role, retrySessionRestore } = useAuth();
  const location = useLocation();
  const decision = evaluateProtectedRoute({
    isInitializing,
    isAuthenticated,
    isUnavailable,
    role,
    requiredRole,
    pathname: location.pathname,
    search: location.search,
  });

  if (decision.action === 'wait') {
    return null;
  }

  if (decision.action === 'unavailable') {
    return <AuthServiceUnavailableCard onRetry={() => retrySessionRestore()} />;
  }

  if (decision.action === 'redirect') {
    return <Navigate to={decision.to} replace />;
  }

  return children;
}

// Protected Admin Tab Redirect Route Guard
function AdminTabGuard({ tab }) {
  const { isAuthenticated, isInitializing, isUnavailable, role, retrySessionRestore } = useAuth();
  const decision = evaluateAdminTabRoute({
    isInitializing,
    isAuthenticated,
    isUnavailable,
    role,
    tab,
  });

  if (decision.action === 'wait') {
    return null;
  }

  if (decision.action === 'unavailable') {
    return <AuthServiceUnavailableCard onRetry={() => retrySessionRestore()} />;
  }

  return <Navigate to={decision.to} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />

      {/* Dynamic Main App Container */}
      <div style={{ position: 'relative', minHeight: '100vh', display: 'flex', flexDirection: 'column', overflowX: 'clip' }}>
        {/* Floating Header Navbar */}
        <Navbar />

        {/* Global Rankings & Recognitions Marquee Ticker */}
        <RankingsMarquee />

        {/* Dynamic Navigation Routes */}
        <div style={{ flexGrow: 1 }}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />

            {/* Dedicated Corporate Training Organized Page */}
            <Route path="/corporate-training" element={<CorporateTraining />} />
            <Route path="/corporate-testimonials" element={<CorporateTestimonials />} />

            {/* Comprehensive Courses Catalog Page */}
            <Route path="/courses" element={<Courses />} />
            <Route path="/courses/:courseId" element={<CourseDetails />} />

            {/* Dedicated Domain Pages */}
            <Route path="/technology" element={<Technology />} />
            <Route path="/management" element={<Management />} />
            <Route path="/personality" element={<Personality />} />
            <Route path="/leadership" element={<Navigate to="/personality" replace />} />

            {/* Dynamic Gallery & Admin CMS */}
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/admin/gallery" element={<AdminTabGuard tab="gallery" />} />
            <Route path="/admin/programs" element={<AdminTabGuard tab="programs" />} />
            <Route path="/admin/previous-programs" element={<AdminTabGuard tab="programs" />} />
            <Route path="/admin/corporate-training" element={<AdminTabGuard tab="corporate-training" />} />

            {/* Checkout / Enrollment temporarily disabled until backend payment support */}
            <Route path="/register" element={<Navigate to="/courses" replace />} />
            <Route path="/apply" element={<Navigate to="/courses" replace />} />
            <Route path="/enroll" element={<Navigate to="/courses" replace />} />
            <Route path="/enrol" element={<Navigate to="/courses" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/login/student" element={<StudentLogin />} />
            <Route path="/login/faculty" element={<FacultyLogin />} />
            <Route path="/login/admin" element={<AdminLogin />} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />

            {/* Contact & Dynamic Dashboard */}
            <Route path="/contact" element={<Contact />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
          </Routes>
        </div>

        {/* Institutional Footer */}
        <Footer />
      </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
