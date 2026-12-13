import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import styles from './CourseEnquiryModal.module.css';

const UNAVAILABLE_ENQUIRY_MESSAGE =
  'Online course enquiry submission is currently unavailable. Please contact the course coordinator or SpoRIC directly using the verified institutional email or phone details below.';

export default function CourseEnquiryModal({ course, isOpen, onClose }) {
  const { user: currentUser, isAuthenticated } = useAuth();

  // Form fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [organization, setOrganization] = useState('');
  const [queryType, setQueryType] = useState('Course Information');
  const [message, setMessage] = useState('');

  const [error, setError] = useState('');

  // Load active backend-verified user profile on open
  useEffect(() => {
    if (!isOpen) {
      setError('');
      return;
    }

    if (isAuthenticated && currentUser) {
      setName(currentUser.fullName || currentUser.name || '');
      setEmail(currentUser.email || '');
      setPhone(currentUser.phone || '');
      setDesignation(currentUser.designation || '');
      setOrganization(currentUser.organization || currentUser.company || '');
    }
  }, [isOpen, isAuthenticated, currentUser]);

  if (!isOpen || !course) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(UNAVAILABLE_ENQUIRY_MESSAGE);
  };

  return (
    <AnimatePresence>
      <div className={styles.modalOverlay} onClick={onClose} role="dialog" aria-modal="true">
        <motion.div
          className={styles.modalContent}
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        >
          <div className={styles.modalHeader}>
            <div className={styles.headerInfo}>
              <span className={styles.badge}>{course.id} • {course.category}</span>
              <h2 className={styles.title}>Enquire About Course</h2>
              <p className={styles.courseSubtitle}>{course.title}</p>
            </div>
            <button className={styles.closeBtn} onClick={onClose} aria-label="Close enquiry modal">
              ✕
            </button>
          </div>

          <div className={styles.modalBody}>
              <form onSubmit={handleSubmit} className={styles.form}>
                <div
                  role="status"
                  style={{
                    background: '#EFF6FF',
                    border: '1px solid #BFDBFE',
                    borderRadius: '8px',
                    padding: '0.75rem 0.9rem',
                    fontSize: '0.84rem',
                    color: '#1E3A8A',
                    lineHeight: 1.5,
                    marginBottom: '0.75rem',
                  }}
                >
                  <div>{UNAVAILABLE_ENQUIRY_MESSAGE}</div>
                  <div style={{ marginTop: '0.35rem', fontWeight: 600 }}>
                    {course.contactEmail || 'deancc.sporic@vit.ac.in'}
                    {' • '}
                    {course.contactNumber || '044 3993 1196 / 73587 82571'}
                  </div>
                </div>
                {currentUser ? (
                  <div className={styles.userNotice}>
                    <svg
                      className={styles.userNoticeIcon}
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="16" x2="12" y2="12" />
                      <line x1="12" y1="8" x2="12.01" y2="8" />
                    </svg>
                    <span>
                      Logged in as <strong className={styles.userNoticeEmail}>{currentUser.email}</strong>. Details auto-filled from your profile.
                    </span>
                  </div>
                ) : null}

                {error && <div className={styles.errorBanner}>{error}</div>}

              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label className={styles.label}>Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Arun Kumar"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={styles.input}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.label}>Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={styles.input}
                    disabled={Boolean(currentUser?.email)}
                  />
                </div>
              </div>

              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label className={styles.label}>Phone Number *</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={styles.input}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.label}>Designation / Role</label>
                  <input
                    type="text"
                    placeholder="e.g. Senior Engineer / Student"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className={styles.input}
                  />
                </div>
              </div>

              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label className={styles.label}>Company / College Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Lucas TVS / L&T / VIT"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className={styles.input}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.label}>Query Topic</label>
                  <select
                    value={queryType}
                    onChange={(e) => setQueryType(e.target.value)}
                    className={styles.select}
                  >
                    <option value="Course Information">Course Information & Syllabus</option>
                    <option value="Schedule & Batches">Upcoming Batches & Timings</option>
                    <option value="Corporate Cohort Pricing">Corporate Cohort Customization</option>
                    <option value="Certification Process">Certification & Evaluation</option>
                    <option value="Other">Other Specific Question</option>
                  </select>
                </div>
              </div>

              <div className={styles.inputGroup}>
                <label className={styles.label}>Your Message / Query Details *</label>
                <textarea
                  required
                  placeholder="Please describe your requirements, questions about the course modules, or preferred training dates..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className={styles.textarea}
                />
              </div>

              <div className={styles.actions}>
                <button type="button" onClick={onClose} className={styles.cancelBtn}>
                  Close
                </button>
                <button
                  type="submit"
                  className={styles.submitBtn}
                  disabled
                  aria-disabled="true"
                  style={{ opacity: 0.6, cursor: 'not-allowed' }}
                >
                  Online Submission Unavailable
                </button>
              </div>
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
