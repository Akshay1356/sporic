import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import styles from './Login.module.css';
import Particles, { ParticlesProvider } from '@tsparticles/react';
import { loadSlim } from '@tsparticles/slim';
import { useAuth } from '../hooks/useAuth';

const BLOCKED_POST_AUTH_PATHS = new Set(['/register', '/apply', '/enroll', '/enrol']);

function getSafeRedirectPath(rawRedirect) {
  if (typeof rawRedirect !== 'string') return '';
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return '';
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return '';
    if (BLOCKED_POST_AUTH_PATHS.has(parsed.pathname.toLowerCase())) {
      return '';
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '';
  }
}

const loginParticlesOptions = {
  fullScreen: { enable: false },
  background: { color: 'transparent' },
  particles: {
    number: { value: 42, density: { enable: true, area: 900 } },
    color: { value: ['#60A5FA', '#38BDF8', '#93C5FD'] },
    links: { enable: true, distance: 145, color: '#60A5FA', opacity: 0.18, width: 1 },
    move: { enable: true, speed: 0.45, direction: 'none', outModes: { default: 'bounce' } },
    opacity: { value: { min: 0.18, max: 0.55 } },
    size: { value: { min: 1, max: 3 } },
  },
  interactivity: {
    detectsOn: 'window',
    events: { onHover: { enable: true, mode: 'grab' }, resize: true },
    modes: { grab: { distance: 170, links: { opacity: 0.45 } } },
  },
  detectRetina: true,
};

// Standard designation options
const DESIGNATION_OPTIONS = [
  'Senior Manager / Director',
  'Corporate Executive',
  'Software Engineer / IT Specialist',
  'Industrial / Manufacturing Engineer',
  'R&D Scientist / Researcher',
  'Student / Scholar',
  'Faculty / Academician',
  'Independent Consultant',
  'Other',
];

// Industry sector options
const INDUSTRY_SECTOR_OPTIONS = [
  'Automotive & Manufacturing',
  'Information Technology & AI',
  'Electronics & Semiconductors',
  'Energy, EV & Power Systems',
  'Healthcare & Biomedical',
  'Aerospace & Defense',
  'Financial Services & Fintech',
  'Education & Research',
  'Other',
];

export default function Login() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, isInitializing, sendOtp, verifyOtp, register, loginWithPassword, loginWithOtp } = useAuth();

  // Role query param: 'admin' or 'student_corporate' (default)
  const initialRole = searchParams.get('role') === 'admin' ? 'admin' : 'student_corporate';
  const initialTab = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const redirectTo = getSafeRedirectPath(searchParams.get('redirect'));

  // Account Type Selection: 'student_corporate' | 'admin'
  const [accountType, setAccountType] = useState(initialRole);

  // Student/Corporate Sub-mode: 'login' | 'register'
  const [subMode, setSubMode] = useState(initialTab);

  // Student/Corporate Login State (Password or OTP)
  const [studentAuthMode, setStudentAuthMode] = useState('password'); // 'password' | 'otp'
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [deviceVerificationRequired, setDeviceVerificationRequired] = useState(false);
  const [loginOtp, setLoginOtp] = useState('');
  const [loginOtpToken, setLoginOtpToken] = useState('');

  // Registration Multi-Step: 1 (Email) -> 2 (Password) -> 3 (OTP) -> 4 (Profile)
  const [regStep, setRegStep] = useState(1);
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regOtp, setRegOtp] = useState('');
  const [regOtpToken, setRegOtpToken] = useState('');
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDesignation, setRegDesignation] = useState('Senior Manager / Director');
  const [regCustomDesignation, setRegCustomDesignation] = useState('');
  const [regCompany, setRegCompany] = useState('');
  const [regIndustry, setRegIndustry] = useState('Automotive & Manufacturing');

  // Admin Login State
  const [adminAuthMode, setAdminAuthMode] = useState('password'); // 'password' | 'otp'
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminOtp, setAdminOtp] = useState('');
  const [adminOtpSent, setAdminOtpSent] = useState(false);
  const [adminOtpToken, setAdminOtpToken] = useState('');

  // Feedback & Timer
  const [timer, setTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  // Synchronize URL query parameters when switching between Login and Apply / Register links
  useEffect(() => {
    setAccountType(initialRole);
    setSubMode(initialTab);
    setError('');
    setInfoMessage('');
  }, [initialRole, initialTab]);

  // Redirect already-authenticated users away from login (unless switching to Admin auth as a non-admin)
  useEffect(() => {
    if (isInitializing || !isAuthenticated || !user) return;
    if (initialRole === 'admin' && user.role !== 'ADMIN') return;
    navigate(redirectTo || '/dashboard', { replace: true });
  }, [isInitializing, isAuthenticated, user, initialRole, redirectTo, navigate]);

  // Cooldown countdown timer
  useEffect(() => {
    if (timer > 0) {
      const interval = setInterval(() => setTimer((t) => t - 1), 1000);
      return () => clearInterval(interval);
    }
  }, [timer]);

  const handleSelectAccountType = (type) => {
    setAccountType(type);
    setError('');
    setInfoMessage('');
    setDeviceVerificationRequired(false);
    setLoginPassword('');
    setLoginOtp('');
    setLoginOtpToken('');
    setAdminPassword('');
    setAdminOtpSent(false);
    setAdminOtp('');
    setAdminOtpToken('');
    setTimer(0);
    setSubMode('login');
    setRegStep(1);
  };

  // Password validation rules (matches backend RegisterRequest: 8-128 chars, upper, lower, digit)
  const passwordRules = {
    hasLength: regPassword.length >= 8 && regPassword.length <= 128,
    hasUpper: /[A-Z]/.test(regPassword),
    hasLower: /[a-z]/.test(regPassword),
    hasNumber: /[0-9]/.test(regPassword),
  };
  const isPasswordValid =
    passwordRules.hasLength &&
    passwordRules.hasUpper &&
    passwordRules.hasLower &&
    passwordRules.hasNumber;

  // ====================================================
  // 1A. STUDENT & CORPORATE: PASSWORD SIGN IN (POST /auth/login)
  // ====================================================
  const handleStudentPasswordLogin = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail.length > 255) {
      return setError('Please enter a valid registered email address.');
    }
    if (!loginPassword) {
      return setError('Please enter your password.');
    }

    setLoading(true);
    setError('');
    setInfoMessage('Signing in to your portal...');

    try {
      const data = await loginWithPassword(cleanEmail, loginPassword, 'STUDENT');
      setLoginPassword('');
      setLoading(false);
      setInfoMessage(`✓ Welcome back, ${data.user?.fullName || data.user?.name || 'Learner'}!`);
      navigate(redirectTo || '/dashboard');
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Sign in failed. Please check your credentials and try again.');
    }
  };

  // ====================================================
  // 1B. STUDENT & CORPORATE: OTP SIGN IN (POST /auth/send-otp -> POST /auth/login-otp)
  // ====================================================
  const handleStudentCorporateLogin = async (e) => {
    e.preventDefault();
    if (loading || (deviceVerificationRequired && timer > 0)) return;

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail.length > 255) {
      return setError('Please enter a valid registered email address.');
    }

    setLoading(true);
    setError('');
    setInfoMessage(`Requesting verification code for ${cleanEmail}...`);

    try {
      const otpRes = await sendOtp(cleanEmail, 'LOGIN');
      setLoginOtpToken(otpRes?.otpToken || '');
      setLoginOtp('');
      setLoading(false);
      setDeviceVerificationRequired(true);
      setTimer(60);
      setInfoMessage(
        `If an eligible account exists for ${cleanEmail}, a 6-digit verification code has been sent.`
      );
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Unable to request verification code. Please try again.');
    }
  };

  // Step for verifying 1-time login code with POST /auth/login-otp (expectedRole: STUDENT)
  const handleVerifyDeviceOtp = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanOtp = loginOtp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return setError('Please enter the 6-digit verification code.');
    }

    setLoading(true);
    setError('');
    setInfoMessage('Verifying your sign-in code...');

    try {
      const data = await loginWithOtp(cleanEmail, cleanOtp, 'STUDENT', loginOtpToken);
      setLoginOtp('');
      setLoginOtpToken('');
      setLoading(false);
      setInfoMessage(`✓ Welcome back, ${data.user?.fullName || data.user?.name || 'Learner'}!`);
      navigate(redirectTo || '/dashboard');
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Invalid or expired verification code.');
    }
  };

  // ====================================================
  // 2. STUDENT & CORPORATE: REGISTRATION STEP 1 (EMAIL)
  // ====================================================
  const handleRegStep1Email = (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = regEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      return setError('Please enter a valid email address.');
    }

    setRegEmail(cleanEmail);
    setError('');
    setInfoMessage('');
    setRegOtp('');
    setRegOtpToken('');
    setEmailVerificationToken('');
    setRegStep(2);
  };

  // ====================================================
  // 3. STUDENT & CORPORATE: REGISTRATION STEP 2 (PASSWORD -> SEND REGISTER OTP)
  // ====================================================
  const handleRegStep2Password = async (e) => {
    e.preventDefault();
    if (loading) return;

    if (!isPasswordValid) {
      return setError('Please meet all the required password security criteria (8–128 characters).');
    }
    if (regPassword !== regConfirmPassword) {
      return setError('Passwords do not match. Please re-confirm your password.');
    }

    setLoading(true);
    setError('');
    setInfoMessage(`Sending verification code to ${regEmail}...`);

    try {
      const otpRes = await sendOtp(regEmail, 'REGISTER');
      setRegOtpToken(otpRes?.otpToken || '');
      setRegOtp('');
      setLoading(false);
      setInfoMessage(
        `✓ If ${regEmail} is eligible for registration, a 6-digit verification code has been sent.`
      );
      setTimer(60);
      setRegStep(3);
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Failed to send verification code. Please try again.');
    }
  };

  // ====================================================
  // 4. STUDENT & CORPORATE: REGISTRATION STEP 3 (VERIFY OTP -> emailVerificationToken)
  // ====================================================
  const handleRegStep3Otp = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanOtp = regOtp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return setError('Please enter the complete 6-digit verification code.');
    }

    setLoading(true);
    setError('');
    setInfoMessage('Verifying email code...');

    try {
      const verifiedRes = await verifyOtp(regEmail, cleanOtp, 'REGISTER', regOtpToken);
      if (!verifiedRes?.verified || !verifiedRes?.emailVerificationToken) {
        throw new Error('Email verification could not be completed. Please request a new code.');
      }
      setEmailVerificationToken(verifiedRes.emailVerificationToken);
      setRegOtp('');
      setLoading(false);
      setInfoMessage('✓ Email verified! Please complete your profile details.');
      setRegStep(4);
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Invalid or expired OTP code. Please check your email.');
    }
  };

  const handleResendRegOtp = async () => {
    if (timer > 0 || loading) return;
    setLoading(true);
    setError('');
    setInfoMessage(`Resending verification code to ${regEmail}...`);

    try {
      const otpRes = await sendOtp(regEmail, 'REGISTER');
      setRegOtpToken(otpRes?.otpToken || '');
      setTimer(60);
      setLoading(false);
      setInfoMessage(`✓ New verification code requested for ${regEmail}.`);
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Could not resend OTP. Please wait and try again.');
    }
  };

  // ====================================================
  // 5. STUDENT & CORPORATE: REGISTRATION STEP 4 (PROFILE -> POST /auth/register)
  // ====================================================
  const handleRegStep4Profile = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanFullName = regFullName.trim();
    const cleanPhone = regPhone.trim().replace(/[\s()-]/g, '');

    if (!cleanFullName || cleanFullName.length > 150) {
      return setError('Please enter your full name (up to 150 characters).');
    }
    if (!/^\+?[1-9]\d{7,14}$/.test(cleanPhone) || cleanPhone.length > 20) {
      return setError('Please enter a valid phone number (8–15 digits, optionally prefixed with +).');
    }
    if (!emailVerificationToken) {
      return setError('Email verification expired. Please return to the verification step.');
    }

    const finalDesignation =
      regDesignation === 'Other'
        ? regCustomDesignation.trim() || null
        : regDesignation;

    setLoading(true);
    setError('');
    setInfoMessage('Creating your verified account...');

    try {
      const registrationPayload = {
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        fullName: cleanFullName,
        phone: cleanPhone,
        designation: finalDesignation,
        organization: regCompany.trim() || null,
        industrySector: regIndustry || null,
        emailVerificationToken,
      };

      await register(registrationPayload);
      setRegPassword('');
      setRegConfirmPassword('');
      setEmailVerificationToken('');
      setRegOtpToken('');
      setLoading(false);
      setInfoMessage('✓ Account created successfully!');
      navigate(redirectTo || '/dashboard');
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Registration failed. Please check your details and try again.');
    }
  };

  // ====================================================
  // 6. ADMIN AUTHENTICATION (POST /auth/login & POST /auth/login-otp)
  // ====================================================
  const handleAdminPasswordLogin = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = adminEmail.trim().toLowerCase();
    if (!cleanEmail || !adminPassword) {
      return setError('Please enter administrator email and password.');
    }

    setLoading(true);
    setError('');
    setInfoMessage('Verifying administrative credentials...');

    try {
      const data = await loginWithPassword(cleanEmail, adminPassword, 'ADMIN');
      if (data.user?.role !== 'ADMIN') {
        throw new Error('Account does not possess Administrator clearance.');
      }
      setAdminPassword('');
      setLoading(false);
      navigate(redirectTo || '/dashboard');
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Admin authentication failed.');
    }
  };

  const handleAdminSendOtp = async (e) => {
    e.preventDefault();
    if (loading || timer > 0) return;

    const cleanEmail = adminEmail.trim().toLowerCase();
    if (!cleanEmail) return setError('Please enter administrator email.');

    setLoading(true);
    setError('');
    setInfoMessage('Sending Administrator security code...');

    try {
      const res = await sendOtp(cleanEmail, 'ADMIN_LOGIN');
      setAdminOtpToken(res?.otpToken || '');
      setAdminOtp('');
      setLoading(false);
      setAdminOtpSent(true);
      setTimer(60);
      setInfoMessage(
        `If ${cleanEmail} has Administrator clearance, a 6-digit security code has been sent.`
      );
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Failed to dispatch security code.');
    }
  };

  const handleAdminOtpLogin = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = adminEmail.trim().toLowerCase();
    const cleanOtp = adminOtp.trim();
    if (!cleanEmail || !/^\d{6}$/.test(cleanOtp)) {
      return setError('Please enter both administrator email and the 6-digit OTP.');
    }

    setLoading(true);
    setError('');
    setInfoMessage('Verifying Administrative OTP clearance...');

    try {
      const data = await loginWithOtp(cleanEmail, cleanOtp, 'ADMIN', adminOtpToken);
      if (data.user?.role !== 'ADMIN') {
        throw new Error('Account lacks Administrator clearance.');
      }
      setAdminOtp('');
      setAdminOtpToken('');
      setLoading(false);
      navigate(redirectTo || '/dashboard');
    } catch (err) {
      setLoading(false);
      setInfoMessage('');
      setError(err.message || 'Invalid OTP or account lacks Administrator clearance.');
    }
  };

  return (
    <div className={styles.loginPage}>
      <ParticlesProvider init={loadSlim}>
        <Particles
          id="login-particles"
          className={styles.particles}
          options={loginParticlesOptions}
        />
      </ParticlesProvider>
      <div className={styles.ambientBackground} aria-hidden="true">
        <span className={`${styles.ambientOrb} ${styles.orbOne}`} />
        <span className={`${styles.ambientOrb} ${styles.orbTwo}`} />
        <span className={`${styles.ambientOrb} ${styles.orbThree}`} />
        <span className={styles.ambientGrid} />
      </div>

      {/* Hero Banner */}
      <section className={styles.banner}>
        <div className="grid-bg" style={{ opacity: 0.45 }} />
        <div className="container">
          <span className="section-label" style={{ marginBottom: '0.5rem' }}>
            VIT-TEC • SPORIC AUTHENTICATION PORTAL
          </span>
          <h1 className={styles.title}>
            {accountType === 'admin'
              ? 'Administrator Access Control'
              : 'Student & Corporate Portal'}
          </h1>
          <p className={styles.subtitle}>
            {accountType === 'admin'
              ? 'Restricted to authorized SpoRIC Directors and System Administrators.'
              : 'Unified portal for corporate executives, industry engineers, scholars, and university students.'}
          </p>
        </div>
      </section>

      {/* Main Authentication Section */}
      <section className={styles.formSection}>
        <div className="container" style={{ maxWidth: '580px' }}>
          {/* ====================================================
              1. ACCOUNT TYPE SELECTION BUTTONS (EXACTLY 2 OPTIONS)
             ==================================================== */}
          <div className={styles.accountSelectorWrapper}>
            <div className={styles.accountSelectorLabel}>CHOOSE ACCOUNT TYPE</div>
            <div className={styles.accountTypeGrid}>
              {/* Option 1: Student & Corporate */}
              <button
                type="button"
                className={`${styles.accountTypeBtn} ${
                  accountType === 'student_corporate' ? styles.accountTypeBtnActive : ''
                }`}
                onClick={() => handleSelectAccountType('student_corporate')}
              >
                <div className={styles.accountTypeContent}>
                  <div className={styles.accountTypeTitle}>Student &amp; Corporate</div>
                  <div className={styles.accountTypeDesc}>
                    Students, Engineers, &amp; Industry Delegates
                  </div>
                </div>
              </button>

              {/* Option 2: Admin */}
              <button
                type="button"
                className={`${styles.accountTypeBtn} ${
                  accountType === 'admin' ? styles.accountTypeBtnActive : ''
                }`}
                onClick={() => handleSelectAccountType('admin')}
              >
                <div className={styles.accountTypeContent}>
                  <div className={styles.accountTypeTitle}>Admin</div>
                  <div className={styles.accountTypeDesc}>
                    Authorized SpoRIC Administrators
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Form Container Card */}
          <div className={styles.formCard}>
            {/* Feedback Notifications */}
            {error && <div className={styles.errorBanner}>{error}</div>}
            {infoMessage && <div className={styles.infoBanner}>{infoMessage}</div>}

            {/* ====================================================
                VIEW A: STUDENT & CORPORATE AUTHENTICATION
               ==================================================== */}
            {accountType === 'student_corporate' && (
              <>
                {/* Mode Selector Tabs: Sign In / Create Account */}
                <div className={styles.modeTabs}>
                  <button
                    type="button"
                    className={`${styles.modeTabBtn} ${
                      subMode === 'login' ? styles.modeTabBtnActive : ''
                    }`}
                    onClick={() => {
                      setSubMode('login');
                      setError('');
                      setInfoMessage('');
                      setDeviceVerificationRequired(false);
                      setLoginPassword('');
                      setLoginOtp('');
                      setLoginOtpToken('');
                      setTimer(0);
                    }}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    className={`${styles.modeTabBtn} ${
                      subMode === 'register' ? styles.modeTabBtnActive : ''
                    }`}
                    onClick={() => {
                      setSubMode('register');
                      setError('');
                      setInfoMessage('');
                      setDeviceVerificationRequired(false);
                      setLoginPassword('');
                      setLoginOtp('');
                      setLoginOtpToken('');
                      setTimer(0);
                      setRegStep(1);
                    }}
                  >
                    Create Account
                  </button>
                </div>

                {/* ----------------------------------------------------
                    1. RETURNING USER: PASSWORD OR OTP SIGN IN
                   ---------------------------------------------------- */}
                {subMode === 'login' && (
                  <div>
                    <div className={styles.modeTabs} style={{ marginBottom: '1.25rem' }}>
                      <button
                        type="button"
                        className={`${styles.modeTabBtn} ${studentAuthMode === 'password' ? styles.modeTabBtnActive : ''}`}
                        onClick={() => {
                          setStudentAuthMode('password');
                          setError('');
                          setInfoMessage('');
                          setDeviceVerificationRequired(false);
                          setLoginPassword('');
                          setLoginOtp('');
                          setLoginOtpToken('');
                          setTimer(0);
                        }}
                      >
                        Password Sign In
                      </button>
                      <button
                        type="button"
                        className={`${styles.modeTabBtn} ${studentAuthMode === 'otp' ? styles.modeTabBtnActive : ''}`}
                        onClick={() => {
                          setStudentAuthMode('otp');
                          setError('');
                          setInfoMessage('');
                          setDeviceVerificationRequired(false);
                          setLoginPassword('');
                          setLoginOtp('');
                          setLoginOtpToken('');
                          setTimer(0);
                        }}
                      >
                        OTP Sign In
                      </button>
                    </div>

                    {studentAuthMode === 'password' ? (
                      <form onSubmit={handleStudentPasswordLogin} className={styles.form}>
                        <div className={styles.formGroup}>
                          <label className={styles.label}>EMAIL ADDRESS *</label>
                          <input
                            type="email"
                            required
                            placeholder="Enter your registered email"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            className={styles.input}
                            autoComplete="email"
                            autoFocus
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>PASSWORD *</label>
                          <input
                            type="password"
                            required
                            placeholder="Enter your account password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            className={styles.input}
                            autoComplete="current-password"
                          />
                        </div>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ width: '100%', padding: '0.85rem', fontWeight: 800, marginTop: '0.5rem' }}
                          disabled={loading}
                        >
                          {loading ? 'Signing In...' : 'Sign In to Portal →'}
                        </button>

                        <div className={styles.switchPrompt}>
                          New to VIT-TEC SpoRIC?{' '}
                          <button
                            type="button"
                            className={styles.textLink}
                            onClick={() => {
                              setSubMode('register');
                              setRegEmail(loginEmail);
                              setRegStep(1);
                              setLoginPassword('');
                              setError('');
                              setInfoMessage('');
                            }}
                          >
                            Create an Account
                          </button>
                        </div>
                      </form>
                    ) : !deviceVerificationRequired ? (
                      <form onSubmit={handleStudentCorporateLogin} className={styles.form}>
                        <div className={styles.formGroup}>
                          <label className={styles.label}>EMAIL ADDRESS *</label>
                          <input
                            type="email"
                            required
                            placeholder="Enter your registered email"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            className={styles.input}
                            autoComplete="email"
                            autoFocus
                          />
                          <span className={styles.hint}>
                            We will send a 6-digit one-time verification code to your email.
                          </span>
                        </div>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ width: '100%', padding: '0.85rem', fontWeight: 800, marginTop: '0.5rem' }}
                          disabled={loading}
                        >
                          {loading ? 'Sending Code...' : 'Send Sign-In OTP →'}
                        </button>

                        <div className={styles.switchPrompt}>
                          New to VIT-TEC SpoRIC?{' '}
                          <button
                            type="button"
                            className={styles.textLink}
                            onClick={() => {
                              setSubMode('register');
                              setRegEmail(loginEmail);
                              setRegStep(1);
                              setError('');
                              setInfoMessage('');
                            }}
                          >
                            Create an Account
                          </button>
                        </div>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyDeviceOtp} className={styles.form}>
                        <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0F172A', margin: '0 0 0.35rem' }}>
                            Device Verification
                          </h3>
                          <p style={{ fontSize: '0.85rem', color: '#64748B', margin: 0 }}>
                            Enter the 6-digit verification code sent to:<br />
                            <strong style={{ color: '#0B2A6F' }}>{loginEmail}</strong>
                          </p>
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>ENTER 6-DIGIT CODE *</label>
                          <input
                            type="text"
                            required
                            maxLength={6}
                            placeholder="• • • • • •"
                            value={loginOtp}
                            onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, ''))}
                            className={styles.otpInput}
                            autoFocus
                          />
                        </div>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ width: '100%', padding: '0.85rem', fontWeight: 800 }}
                          disabled={loading || loginOtp.length < 6}
                        >
                          {loading ? 'Verifying...' : 'Verify & Enter Portal →'}
                        </button>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                          <button
                            type="button"
                            className={styles.textLink}
                            onClick={() => {
                              setDeviceVerificationRequired(false);
                              setError('');
                            }}
                          >
                            ← Change Email
                          </button>

                          <button
                            type="button"
                            className={styles.resendBtn}
                            onClick={handleStudentCorporateLogin}
                            disabled={timer > 0 || loading}
                          >
                            {timer > 0 ? `Resend Code in ${timer}s` : 'Resend Code'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* ----------------------------------------------------
                    2. NEW USER: 4-STEP REGISTRATION FLOW
                   ---------------------------------------------------- */}
                {subMode === 'register' && (
                  <div>
                    {/* Step Progress Bar */}
                    <div className={styles.stepProgressContainer}>
                      <div className={`${styles.stepIndicator} ${regStep >= 1 ? styles.stepActive : ''}`}>
                        <div className={styles.stepCircle}>{regStep > 1 ? '✓' : '1'}</div>
                        <span className={styles.stepTitle}>Email</span>
                      </div>
                      <div className={`${styles.stepLine} ${regStep >= 2 ? styles.stepLineActive : ''}`} />
                      <div className={`${styles.stepIndicator} ${regStep >= 2 ? styles.stepActive : ''}`}>
                        <div className={styles.stepCircle}>{regStep > 2 ? '✓' : '2'}</div>
                        <span className={styles.stepTitle}>Password</span>
                      </div>
                      <div className={`${styles.stepLine} ${regStep >= 3 ? styles.stepLineActive : ''}`} />
                      <div className={`${styles.stepIndicator} ${regStep >= 3 ? styles.stepActive : ''}`}>
                        <div className={styles.stepCircle}>{regStep > 3 ? '✓' : '3'}</div>
                        <span className={styles.stepTitle}>Verify</span>
                      </div>
                      <div className={`${styles.stepLine} ${regStep >= 4 ? styles.stepLineActive : ''}`} />
                      <div className={`${styles.stepIndicator} ${regStep >= 4 ? styles.stepActive : ''}`}>
                        <div className={styles.stepCircle}>4</div>
                        <span className={styles.stepTitle}>Profile</span>
                      </div>
                    </div>

                    {/* STEP 1: EMAIL */}
                    {regStep === 1 && (
                      <form onSubmit={handleRegStep1Email} className={styles.form}>
                        <div className={styles.formGroup}>
                          <label className={styles.label}>EMAIL ADDRESS *</label>
                          <input
                            type="email"
                            required
                            placeholder="Enter your personal or corporate email"
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            className={styles.input}
                            autoFocus
                          />
                          <span className={styles.hint}>
                            We will send a 6-digit verification code to this address.
                          </span>
                        </div>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ width: '100%', padding: '0.85rem', fontWeight: 800 }}
                          disabled={loading}
                        >
                          {loading ? 'Validating Email...' : 'Continue to Password Creation →'}
                        </button>

                        <div className={styles.switchPrompt}>
                          Already have an account?{' '}
                          <button
                            type="button"
                            className={styles.textLink}
                            onClick={() => {
                              setSubMode('login');
                              setLoginEmail(regEmail);
                              setError('');
                            }}
                          >
                            Sign In
                          </button>
                        </div>
                      </form>
                    )}

                    {/* STEP 2: CREATE PASSWORD */}
                    {regStep === 2 && (
                      <form onSubmit={handleRegStep2Password} className={styles.form}>
                        <div className={styles.formGroup}>
                          <label className={styles.label}>CREATE PASSWORD *</label>
                          <input
                            type="password"
                            required
                            placeholder="Create a strong account password"
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            className={styles.input}
                            autoFocus
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>CONFIRM PASSWORD *</label>
                          <input
                            type="password"
                            required
                            placeholder="Re-type your password"
                            value={regConfirmPassword}
                            onChange={(e) => setRegConfirmPassword(e.target.value)}
                            className={styles.input}
                          />
                        </div>

                        {/* Password Checklist */}
                        <div className={styles.passwordRulesBox}>
                          <div className={styles.passwordRuleItem}>
                            <span className={passwordRules.hasLength ? styles.ruleCheckPassed : styles.ruleCheckFailed}>
                              {passwordRules.hasLength ? '✓' : '•'}
                            </span>
                            <span>Minimum 8 characters</span>
                          </div>
                          <div className={styles.passwordRuleItem}>
                            <span className={passwordRules.hasUpper ? styles.ruleCheckPassed : styles.ruleCheckFailed}>
                              {passwordRules.hasUpper ? '✓' : '•'}
                            </span>
                            <span>At least one uppercase letter (A-Z)</span>
                          </div>
                          <div className={styles.passwordRuleItem}>
                            <span className={passwordRules.hasLower ? styles.ruleCheckPassed : styles.ruleCheckFailed}>
                              {passwordRules.hasLower ? '✓' : '•'}
                            </span>
                            <span>At least one lowercase letter (a-z)</span>
                          </div>
                          <div className={styles.passwordRuleItem}>
                            <span className={passwordRules.hasNumber ? styles.ruleCheckPassed : styles.ruleCheckFailed}>
                              {passwordRules.hasNumber ? '✓' : '•'}
                            </span>
                            <span>At least one number (0-9)</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setRegStep(1)}
                            style={{ flex: 1 }}
                          >
                            ← Back
                          </button>
                          <button
                            type="submit"
                            className="btn btn-primary"
                            style={{ flex: 2, fontWeight: 800 }}
                            disabled={loading || !isPasswordValid || regPassword !== regConfirmPassword}
                          >
                            {loading ? 'Sending OTP...' : 'Continue to Verification →'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* STEP 3: EMAIL OTP VERIFICATION */}
                    {regStep === 3 && (
                      <form onSubmit={handleRegStep3Otp} className={styles.form}>
                        <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A', margin: '0 0 0.35rem' }}>
                            VERIFY YOUR EMAIL
                          </h3>
                          <p style={{ fontSize: '0.88rem', color: '#64748B', margin: 0 }}>
                            A 6-digit verification code has been sent to:<br />
                            <strong style={{ color: '#0B2A6F' }}>{regEmail}</strong>
                          </p>
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>ENTER 6-DIGIT CODE *</label>
                          <input
                            type="text"
                            required
                            maxLength={6}
                            placeholder="• • • • • •"
                            value={regOtp}
                            onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, ''))}
                            className={styles.otpInput}
                            autoFocus
                          />
                        </div>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ width: '100%', padding: '0.85rem', fontWeight: 800 }}
                          disabled={loading || regOtp.length < 6}
                        >
                          {loading ? 'Verifying...' : 'Verify Email →'}
                        </button>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                          <button
                            type="button"
                            className={styles.textLink}
                            onClick={() => setRegStep(2)}
                          >
                            ← Back
                          </button>

                          <button
                            type="button"
                            className={styles.resendBtn}
                            onClick={handleResendRegOtp}
                            disabled={timer > 0 || loading}
                          >
                            {timer > 0 ? `Resend Code in ${timer}s` : 'Resend OTP'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* STEP 4: PROFILE DETAILS */}
                    {regStep === 4 && (
                      <form onSubmit={handleRegStep4Profile} className={styles.form}>
                        <div style={{ marginBottom: '1.25rem' }}>
                          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A', margin: '0 0 0.35rem' }}>
                            Complete Your Profile
                          </h3>
                          <p style={{ fontSize: '0.85rem', color: '#64748B', margin: 0 }}>
                            This information will automatically be saved and used for your training certifications and course enrollments.
                          </p>
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>FULL NAME *</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Akshay Prakash"
                            value={regFullName}
                            onChange={(e) => setRegFullName(e.target.value)}
                            className={styles.input}
                            autoFocus
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>
                            EMAIL ADDRESS <span className={styles.readOnlyBadge}>VERIFIED / READ-ONLY</span>
                          </label>
                          <input
                            type="email"
                            readOnly
                            disabled
                            value={regEmail}
                            className={`${styles.input} ${styles.readOnlyInput}`}
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>PHONE NUMBER *</label>
                          <input
                            type="tel"
                            required
                            placeholder="e.g. +91 99403 51232"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>DESIGNATION / PROFESSIONAL ROLE *</label>
                          <select
                            value={regDesignation}
                            onChange={(e) => setRegDesignation(e.target.value)}
                            className={styles.select}
                          >
                            {DESIGNATION_OPTIONS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>

                        {regDesignation === 'Other' && (
                          <div className={styles.formGroup}>
                            <label className={styles.label}>SPECIFY ROLE *</label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Chief Architect / Lead Consultant"
                              value={regCustomDesignation}
                              onChange={(e) => setRegCustomDesignation(e.target.value)}
                              className={styles.input}
                            />
                          </div>
                        )}

                        <div className={styles.formGroup}>
                          <label className={styles.label}>COMPANY / UNIVERSITY NAME</label>
                          <input
                            type="text"
                            placeholder="e.g. LUCAS / Ford / VIT Chennai"
                            value={regCompany}
                            onChange={(e) => setRegCompany(e.target.value)}
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.label}>INDUSTRY / DOMAIN SECTOR</label>
                          <select
                            value={regIndustry}
                            onChange={(e) => setRegIndustry(e.target.value)}
                            className={styles.select}
                          >
                            {INDUSTRY_SECTOR_OPTIONS.map((sec) => (
                              <option key={sec} value={sec}>
                                {sec}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ width: '100%', padding: '0.9rem', fontWeight: 800, marginTop: '0.5rem' }}
                          disabled={loading}
                        >
                          {loading ? 'Creating Account...' : 'Complete Profile & Register →'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </>
            )}

            {/* ====================================================
                VIEW B: ADMIN AUTHENTICATION (DEDICATED)
               ==================================================== */}
            {accountType === 'admin' && (
              <div>
                <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                  <span className={styles.adminClearanceBadge}>RESTRICTED CLEARANCE</span>
                  <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A', margin: '0.5rem 0 0.25rem' }}>
                    Administrator Login
                  </h3>
                  <p style={{ fontSize: '0.85rem', color: '#64748B', margin: 0 }}>
                    Enter your authorized administrative credentials to access the SpoRIC Management Dashboard.
                  </p>
                </div>

                {/* Admin Auth Mode Toggle: Password vs OTP */}
                <div className={styles.modeTabs} style={{ marginBottom: '1.25rem' }}>
                  <button
                    type="button"
                    className={`${styles.modeTabBtn} ${adminAuthMode === 'password' ? styles.modeTabBtnActive : ''}`}
                    onClick={() => {
                      setAdminAuthMode('password');
                      setError('');
                      setInfoMessage('');
                    }}
                  >
                    Admin Password
                  </button>
                  <button
                    type="button"
                    className={`${styles.modeTabBtn} ${adminAuthMode === 'otp' ? styles.modeTabBtnActive : ''}`}
                    onClick={() => {
                      setAdminAuthMode('otp');
                      setError('');
                      setInfoMessage('');
                    }}
                  >
                    Admin OTP
                  </button>
                </div>

                {adminAuthMode === 'password' ? (
                  <form onSubmit={handleAdminPasswordLogin} className={styles.form}>
                    <div className={styles.formGroup}>
                      <label className={styles.label}>ADMINISTRATOR EMAIL *</label>
                      <input
                        type="email"
                        required
                        placeholder="e.g. deancc.sporic@vit.ac.in"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        className={styles.input}
                        autoFocus
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label}>ADMINISTRATOR PASSWORD *</label>
                      <input
                        type="password"
                        required
                        placeholder="Enter admin password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        className={styles.input}
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn btn-primary"
                      style={{ width: '100%', padding: '0.85rem', fontWeight: 800, background: '#0F172A' }}
                      disabled={loading}
                    >
                      {loading ? 'Verifying Clearance...' : 'Authenticate as Admin →'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={adminOtpSent ? handleAdminOtpLogin : handleAdminSendOtp} className={styles.form}>
                    <div className={styles.formGroup}>
                      <label className={styles.label}>ADMINISTRATOR EMAIL *</label>
                      <input
                        type="email"
                        required
                        placeholder="e.g. deancc.sporic@vit.ac.in"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        className={styles.input}
                        autoFocus
                      />
                    </div>

                    {adminOtpSent && (
                      <div className={styles.formGroup}>
                        <label className={styles.label}>ADMINISTRATOR 6-DIGIT OTP *</label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          placeholder="• • • • • •"
                          value={adminOtp}
                          onChange={(e) => setAdminOtp(e.target.value.replace(/\D/g, ''))}
                          className={styles.otpInput}
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      className="btn btn-primary"
                      style={{ width: '100%', padding: '0.85rem', fontWeight: 800, background: '#0F172A' }}
                      disabled={loading}
                    >
                      {loading
                        ? 'Processing...'
                        : adminOtpSent
                        ? 'Verify Admin OTP & Access Dashboard →'
                        : 'Send Administrator OTP Code →'}
                    </button>

                    {adminOtpSent && (
                      <div style={{ textAlign: 'right', marginTop: '0.75rem' }}>
                        <button
                          type="button"
                          className={styles.resendBtn}
                          onClick={handleAdminSendOtp}
                          disabled={timer > 0 || loading}
                        >
                          {timer > 0 ? `Resend Code in ${timer}s` : 'Resend Code'}
                        </button>
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
