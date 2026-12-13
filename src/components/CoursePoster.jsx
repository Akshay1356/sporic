import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getDefaultCourseImage } from '../services/courseService';
import styles from './CoursePoster.module.css';

export default function CoursePoster({ course, className = '' }) {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  // Use backend course image if available, otherwise neutral existing institutional domain image
  const bgImage = course?.image || getDefaultCourseImage(course?.domain);
  const categoryLabel = String(course?.category || '').replace(/^:\s*/, '').trim();
  const hasCertification =
    typeof course?.hasCertification === 'boolean'
      ? course.hasCertification
      : Array.isArray(course?.features) &&
        course.features.some((f) =>
          /\bcertific(?:ate|ation)\s+of\s+completion\b/i.test(String(f))
        );
  const certificationText = course?.certificationText || 'Certificate of Completion';
  const hasCoordinator = Boolean(course?.contactPerson || course?.contactEmail || course?.contactNumber);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (!isLightboxOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsLightboxOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isLightboxOpen]);

  if (!course) return null;

  return (
    <>
      {/* Clickable Poster Card */}
      <div
        className={`${styles.posterContainer} ${className}`}
        onClick={() => setIsLightboxOpen(true)}
        role="button"
        tabIndex={0}
        aria-label={`View official training poster for ${course.title}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsLightboxOpen(true);
          }
        }}
      >
        {/* Poster Visual Frame */}
        <div className={styles.posterCard}>
          {/* Background Layer with Dark Gradient Overlay */}
          <div
            className={styles.posterBg}
            style={{ backgroundImage: `url(${bgImage})` }}
          />
          <div className={styles.posterOverlay} />

          {/* Institutional Header */}
          <div className={styles.posterHeader}>
            <div className={styles.vitBrandRow}>
              <img
                src="/vit_logo.png"
                alt="VIT University"
                className={styles.vitLogo}
              />
              <div className={styles.brandTextWrap}>
                <span className={styles.vitTitle}>VIT CHENNAI</span>
                <span className={styles.sporicSub}>SpoRIC • VIT-TEC</span>
              </div>
            </div>
            <span className={styles.posterCourseCode}>{course.id}</span>
          </div>

          {/* Poster Center Headline */}
          <div className={styles.posterBody}>
            <div className={styles.domainPill}>
              {course.domain}
              {categoryLabel ? ` • ${categoryLabel}` : ''}
            </div>
            <h2 className={styles.posterTitle}>{course.title}</h2>
            {course.shortDescription && (
              <p className={styles.posterTagline}>{course.shortDescription}</p>
            )}

            {/* Key Outcomes / Highlights */}
            {Array.isArray(course.learn) && course.learn.filter(Boolean).length > 0 && (
              <div className={styles.outcomesList}>
                {course.learn.filter(Boolean).slice(0, 3).map((item, idx) => (
                  <div key={idx} className={styles.outcomeItem}>
                    <span className={styles.checkIcon}>✓</span>
                    <span className={styles.outcomeText}>{item}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Poster Footer Metadata (Duration, Mode, and Certification only when supported) */}
          <div
            className={styles.posterFooter}
            style={hasCertification ? undefined : { gridTemplateColumns: 'repeat(2, 1fr)' }}
          >
            {course.hours && (
              <div className={styles.footerMetaCol}>
                <span className={styles.metaLabel}>Duration</span>
                <span className={styles.metaVal}>{course.hours} Hours</span>
              </div>
            )}
            {course.mode && (
              <div className={styles.footerMetaCol}>
                <span className={styles.metaLabel}>Mode</span>
                <span className={styles.metaVal} style={{ textTransform: 'capitalize' }}>
                  {course.mode}
                </span>
              </div>
            )}
            {hasCertification && (
              <div className={styles.footerMetaCol}>
                <span className={styles.metaLabel}>Certification</span>
                <span className={styles.metaVal}>{certificationText}</span>
              </div>
            )}
          </div>

          {/* Hover Zoom Hint */}
          <div className={styles.zoomHintOverlay}>
            <div className={styles.zoomIconCircle}>
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                <line x1="11" y1="8" x2="11" y2="14" />
                <line x1="8" y1="11" x2="14" y2="11" />
              </svg>
            </div>
            <span className={styles.zoomHintText}>Click to View Full Poster</span>
          </div>
        </div>
      </div>

      {/* Full-screen Lightbox Modal (Just like the Gallery) */}
      <AnimatePresence>
        {isLightboxOpen && (
          <motion.div
            className={styles.lightboxBackdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsLightboxOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label={`Full size poster for ${course.title}`}
          >
            {/* Top Toolbar */}
            <div className={styles.lightboxToolbar} onClick={(e) => e.stopPropagation()}>
              <div className={styles.posterBadge}>
                {course.id} • Official Training Poster
              </div>
              <button
                className={styles.closeBtn}
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Close Lightbox"
              >
                ✕
              </button>
            </div>

            {/* Main Stage Poster Display */}
            <div
              className={styles.lightboxStage}
              onClick={(e) => e.stopPropagation()}
            >
              <motion.div
                className={styles.modalPosterWrap}
                initial={{ opacity: 0, scale: 0.94, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 15 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                {/* High Resolution Modal Poster */}
                <div className={styles.modalPoster}>
                  <div
                    className={styles.posterBg}
                    style={{ backgroundImage: `url(${bgImage})` }}
                  />
                  <div className={styles.posterOverlay} />

                  {/* Header */}
                  <div className={styles.modalPosterHeader}>
                    <div className={styles.vitBrandRow}>
                      <img
                        src="/vit_logo.png"
                        alt="VIT University"
                        className={styles.modalVitLogo}
                      />
                      <div>
                        <div className={styles.modalVitTitle}>VELLORE INSTITUTE OF TECHNOLOGY</div>
                        <div className={styles.modalSporicSub}>
                          Sponsored Research and Industrial Consultancy (SpoRIC) • VIT-TEC
                        </div>
                      </div>
                    </div>
                    <div className={styles.modalCourseCodeBox}>
                      <span className={styles.modalCourseCode}>{course.id}</span>
                      {course.mode && (
                        <span className={styles.modalModeTag}>{course.mode.toUpperCase()}</span>
                      )}
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className={styles.modalPosterBody}>
                    <span className={styles.modalDomainBadge}>
                      {course.domain}
                      {categoryLabel ? ` › ${categoryLabel}` : ''}
                    </span>
                    <h1 className={styles.modalPosterTitle}>{course.title}</h1>
                    {course.shortDescription && (
                      <p className={styles.modalTagline}>{course.shortDescription}</p>
                    )}

                    {/* Learn Highlights Grid */}
                    {Array.isArray(course.learn) && course.learn.filter(Boolean).length > 0 && (
                      <div className={styles.modalOutcomesSection}>
                        <h4 className={styles.modalSectionTitle}>KEY LEARNING OUTCOMES</h4>
                        <div className={styles.modalOutcomesGrid}>
                          {course.learn.filter(Boolean).map((item, idx) => (
                            <div key={idx} className={styles.modalOutcomeCard}>
                              <span className={styles.checkIcon}>✓</span>
                              <span className={styles.modalOutcomeText}>{item}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Modules Pills */}
                    {Array.isArray(course.modules) && course.modules.length > 0 && (
                      <div className={styles.modalModulesSection}>
                        <h4 className={styles.modalSectionTitle}>CURRICULUM MODULES</h4>
                        <div className={styles.modalModulesWrap}>
                          {course.modules.map((mod, idx) => {
                            const rawTitle = typeof mod === 'object' && mod !== null ? mod.title : String(mod || '');
                            const cleanTitle = (rawTitle || '').replace(/^Module\s*\d+\s*:\s*/i, '').trim();
                            return (
                              <span key={idx} className={styles.modalModulePill}>
                                Module {idx + 1}: {cleanTitle}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer Details (no fabricated coordinator/certification or prices/dates) */}
                  <div className={styles.modalPosterFooter}>
                    {course.hours && (
                      <div className={styles.modalFooterItem}>
                        <span className={styles.footerLabel}>TRAINING DURATION</span>
                        <span className={styles.footerHighlight}>{course.hours} Hours</span>
                      </div>
                    )}
                    {hasCoordinator && (
                      <div className={styles.modalFooterItem}>
                        <span className={styles.footerLabel}>COORDINATOR</span>
                        {course.contactPerson && (
                          <span className={styles.footerHighlight}>{course.contactPerson}</span>
                        )}
                        {(course.contactEmail || course.contactNumber) && (
                          <span className={styles.footerSub}>
                            {[course.contactEmail, course.contactNumber].filter(Boolean).join(' • ')}
                          </span>
                        )}
                      </div>
                    )}
                    {hasCertification && (
                      <div className={styles.modalFooterItem}>
                        <span className={styles.footerLabel}>CERTIFICATION</span>
                        <span className={styles.footerHighlight}>{certificationText}</span>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
