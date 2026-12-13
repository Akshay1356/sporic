import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import styles from './Profile.module.css';

const STANDARD_DESIGNATIONS = [
  'Corporate Executive',
  'Senior Manager / Director',
  'Software Engineer / IT Specialist',
  'Industrial / Manufacturing Engineer',
  'Student / Researcher',
  'Faculty / Academician',
  'Independent Consultant',
];

const STANDARD_INDUSTRY_SECTORS = [
  'Automotive & Manufacturing',
  'Information Technology & Software',
  'Renewable Energy & Power',
  'Banking & Financial Services',
  'Higher Education & Research',
  'Consulting & Corporate Strategy',
];

export default function Profile() {
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    isInitializing,
    isUnavailable,
    refreshUser,
    updateProfile,
    retrySessionRestore,
  } = useAuth();
  const hasFetchedMeRef = useRef(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('Corporate Executive');
  const [customDesignation, setCustomDesignation] = useState('');
  const [organization, setOrganization] = useState('');
  const [industrySector, setIndustrySector] = useState('Automotive & Manufacturing');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!isInitializing && !isUnavailable && !isAuthenticated) {
      navigate('/login?redirect=/profile', { replace: true });
    }
  }, [isAuthenticated, isInitializing, isUnavailable, navigate]);

  useEffect(() => {
    if (!isAuthenticated || hasFetchedMeRef.current) return;
    hasFetchedMeRef.current = true;
    refreshUser().catch((err) => {
      if (err?.status === 401) {
        navigate('/login?redirect=/profile', { replace: true });
      } else {
        setError(err?.message || 'Unable to load latest profile details from the server.');
      }
    });
  }, [isAuthenticated, refreshUser, navigate]);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName || user.name || '');
    setEmail(user.email || '');
    setPhone(user.phone || '');

    const isAdminUser = (user.role || '').toUpperCase() === 'ADMIN';
    if (isAdminUser) {
      setDesignation('Other');
      setCustomDesignation(user.designation || 'Dean, SpoRIC');
    } else if (user.designation && STANDARD_DESIGNATIONS.includes(user.designation)) {
      setDesignation(user.designation);
      setCustomDesignation('');
    } else if (user.designation) {
      setDesignation('Other');
      setCustomDesignation(user.designation);
    }

    setOrganization(user.organization || user.company || '');
    setIndustrySector(user.industrySector || 'Automotive & Manufacturing');
  }, [user]);

  const isAdmin = (user?.role || '').toUpperCase() === 'ADMIN';

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanFullName = fullName.trim();
    if (!cleanFullName) return setError('Please enter your full name.');
    if (cleanFullName.length > 150) return setError('Full name must not exceed 150 characters.');

    const cleanPhoneInput = phone.trim();
    if (!cleanPhoneInput) return setError('Please enter a valid phone number.');

    const normalizedPhone = cleanPhoneInput.replace(/[\s()-]/g, '');
    if (!/^\+?[1-9]\d{7,14}$/.test(normalizedPhone)) {
      return setError('Please enter a valid phone number format (e.g. +91 98765 43210).');
    }

    const finalDesignation = isAdmin
      ? (customDesignation.trim() || user?.designation || 'Dean, SpoRIC')
      : (designation === 'Other' ? (customDesignation.trim() || 'Professional') : designation);

    if (finalDesignation.length > 150) {
      return setError('Designation must not exceed 150 characters.');
    }

    const cleanOrg = organization.trim();
    if (cleanOrg.length > 255) {
      return setError('Organization name must not exceed 255 characters.');
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await updateProfile({
        fullName: cleanFullName,
        phone: normalizedPhone,
        designation: finalDesignation,
        organization: cleanOrg || null,
        industrySector: isAdmin ? (user?.industrySector ?? null) : (industrySector || null),
      });

      setLoading(false);
      setSuccess('✓ Profile saved successfully! Your details are up-to-date.');
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setLoading(false);
      if (err?.status === 401) {
        navigate('/login?redirect=/profile', { replace: true });
        return;
      }
      setError(err.message || 'Failed to save profile changes.');
    }
  };

  if (isInitializing) {
    return (
      <div className={styles.profilePage}>
        <section className={styles.section}>
          <div className="container">
            <div className={styles.profileCard}>
              <p>Loading your profile...</p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (isUnavailable && !user) {
    return (
      <div className={styles.profilePage}>
        <section className={styles.section}>
          <div className="container">
            <div className={styles.profileCard}>
              <div className={styles.errorBanner}>
                Unable to verify your session with the server. Please check your connection and try again.
              </div>
              <button type="button" className={styles.saveBtn} onClick={() => retrySessionRestore()}>
                Retry Connection
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className={styles.profilePage}>
      {/* Banner */}
      <section className={styles.banner}>
        <div className="grid-bg" style={{ opacity: 0.5 }} />
        <div className="container">
          <span className="section-label">User Account Settings</span>
          <h1 className={styles.title}>Your Profile</h1>
          <p className={styles.subtitle}>
            Manage your professional details, contact information, and institutional credentials for VIT-TEC courses and certifications.
          </p>
        </div>
      </section>

      {/* Main Profile Form */}
      <section className={styles.section}>
        <div className="container">
          <motion.div
            className={styles.profileCard}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          >
            {/* Header with Avatar */}
              <div className={styles.avatarHeader}>
                <div className={styles.avatarCircle}>
                  {(fullName || email || 'U')[0].toUpperCase()}
                </div>
                <div className={styles.avatarInfo}>
                  <h2>{fullName || 'Your Name'}</h2>
                  <p>
                    {email} <span className={styles.roleBadge}>{user.role || 'STUDENT'}</span>
                  </p>
                </div>
              </div>

              {error && <div className={styles.errorBanner}>{error}</div>}
              {success && <div className={styles.successBanner}>{success}</div>}

              <form onSubmit={handleSaveProfile}>
                <div className={styles.formGrid}>
                  <div className={styles.inputGroup}>
                    <label className={styles.label}>Full Name *</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Dr. Dean SpoRIC"
                      className={styles.input}
                    />
                  </div>

                  <div className={styles.inputGroup}>
                    <label className={styles.label}>Email Address (Read-Only)</label>
                    <input
                      type="email"
                      disabled
                      value={email}
                      className={styles.input}
                    />
                  </div>
                </div>

                {isAdmin ? (
                  <>
                    <div className={styles.formGrid}>
                      <div className={styles.inputGroup}>
                        <label className={styles.label}>Phone Number *</label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className={styles.input}
                        />
                      </div>

                      <div className={styles.inputGroup}>
                        <label className={styles.label}>Specify Your Designation *</label>
                        <input
                          type="text"
                          required
                          value={customDesignation}
                          onChange={(e) => setCustomDesignation(e.target.value)}
                          placeholder="e.g. Operations Specialist"
                          className={styles.input}
                        />
                      </div>
                    </div>

                    <div className={styles.fullWidthGroup}>
                      <label className={styles.label}>Company / University Name</label>
                      <input
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="e.g. Lucas TVS / L&T / VIT Chennai"
                        className={styles.input}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className={styles.formGrid}>
                      <div className={styles.inputGroup}>
                        <label className={styles.label}>Phone Number *</label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className={styles.input}
                        />
                      </div>

                      <div className={styles.inputGroup}>
                        <label className={styles.label}>Designation / Professional Role *</label>
                        <select
                          value={designation}
                          onChange={(e) => setDesignation(e.target.value)}
                          className={styles.select}
                        >
                          <option value="Corporate Executive">Corporate Executive</option>
                          <option value="Senior Manager / Director">Senior Manager / Director</option>
                          <option value="Software Engineer / IT Specialist">Software Engineer / IT Specialist</option>
                          <option value="Industrial / Manufacturing Engineer">Industrial / Manufacturing Engineer</option>
                          <option value="Student / Researcher">Student / Researcher</option>
                          <option value="Faculty / Academician">Faculty / Academician</option>
                          <option value="Independent Consultant">Independent Consultant</option>
                          <option value="Other">Other (Specify below)</option>
                        </select>
                      </div>
                    </div>

                    {designation === 'Other' && (
                      <div className={styles.fullWidthGroup}>
                        <label className={styles.label}>Specify Your Designation *</label>
                        <input
                          type="text"
                          required
                          value={customDesignation}
                          onChange={(e) => setCustomDesignation(e.target.value)}
                          placeholder="e.g. Operations Specialist"
                          className={styles.input}
                        />
                      </div>
                    )}

                    <div className={styles.formGrid}>
                      <div className={styles.inputGroup}>
                        <label className={styles.label}>Company / University Name</label>
                        <input
                          type="text"
                          value={organization}
                          onChange={(e) => setOrganization(e.target.value)}
                          placeholder="e.g. Lucas TVS / L&T / VIT Chennai"
                          className={styles.input}
                        />
                      </div>

                      <div className={styles.inputGroup}>
                        <label className={styles.label}>Industry / Domain Sector</label>
                        <select
                          value={industrySector}
                          onChange={(e) => setIndustrySector(e.target.value)}
                          className={styles.select}
                        >
                          {STANDARD_INDUSTRY_SECTORS.map((sector) => (
                            <option key={sector} value={sector}>
                              {sector}
                            </option>
                          ))}
                          {industrySector && !STANDARD_INDUSTRY_SECTORS.includes(industrySector) && (
                            <option value={industrySector}>{industrySector}</option>
                          )}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div className={styles.btnRow}>
                  <div className={styles.navLinksGroup}>
                    <Link to="/courses" className={styles.navLinkBtn}>
                      ← Browse Courses
                    </Link>
                    <Link to="/dashboard" className={styles.navLinkBtn}>
                      Go to Dashboard →
                    </Link>
                  </div>

                  <button type="submit" className={styles.saveBtn} disabled={loading}>
                    {loading ? 'Saving Profile...' : '💾 Save Changes'}
                  </button>
                </div>
              </form>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
