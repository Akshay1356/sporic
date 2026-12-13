import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useCourseDetails } from '../hooks/useCourses';
import { COURSE_STATUS } from '../services/courseService';
import GlassCard from '../components/GlassCard';
import CoursePoster from '../components/CoursePoster';
import CourseEnquiryModal from '../components/CourseEnquiryModal';
import styles from './CourseDetails.module.css';

export default function CourseDetails() {
  const { courseId } = useParams();
  const { course, loading, notFound, error, reload } = useCourseDetails(courseId);
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);

  if (loading) {
    return (
      <div className={styles.containerNotFound}>
        <GlassCard padding="lg" className={styles.errorCard}>
          <h2>Loading Course Details...</h2>
          <p>Fetching official curriculum and program information from the server.</p>
        </GlassCard>
      </div>
    );
  }

  if (error && !notFound) {
    return (
      <div className={styles.containerNotFound}>
        <GlassCard padding="lg" className={styles.errorCard}>
          <h2>Unable to Load Course</h2>
          <p>{error}</p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginTop: '1.5rem', flexWrap: 'wrap' }}>
            <button type="button" onClick={reload} className="btn btn-primary">
              Retry
            </button>
            <Link to="/courses" className="btn btn-secondary">
              Browse All Courses
            </Link>
          </div>
        </GlassCard>
      </div>
    );
  }

  if (notFound || !course) {
    return (
      <div className={styles.containerNotFound}>
        <GlassCard padding="lg" className={styles.errorCard}>
          <h2>Course Not Found</h2>
          <p>The requested course code (<strong>{courseId}</strong>) is not available in our public catalog.</p>
          <Link to="/courses" className="btn btn-primary" style={{ marginTop: '1.5rem' }}>
            Browse All Courses
          </Link>
        </GlassCard>
      </div>
    );
  }

  const isRegistrationOpen = course.status === COURSE_STATUS.OPEN;
  const syllabusPdf = course.syllabusPdf?.url ? course.syllabusPdf : null;
  const categoryLabel = String(course.category || '').replace(/^:\s*/, '').trim();

  return (
    <div className={styles.courseDetailsPage}>
      {/* Hero Header with Live Event Poster */}
      <section className={styles.heroSection}>
        <div className="grid-bg" style={{ opacity: 0.5 }} />
        <div className="container">
          <div className={styles.heroGrid}>
            <div className={styles.heroInfo}>
              <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <span className="tag tag-cyan">{course.id}</span>
                {course.status && (
                  <span
                    style={{
                      padding: '0.2rem 0.65rem',
                      borderRadius: '9999px',
                      fontSize: '0.75rem',
                      fontWeight: '800',
                      background: isRegistrationOpen ? 'rgba(16, 185, 129, 0.2)' : 'rgba(148, 163, 184, 0.2)',
                      border: isRegistrationOpen ? '1px solid #10B981' : '1px solid rgba(203, 213, 225, 0.45)',
                      color: isRegistrationOpen ? '#6EE7B7' : '#E2E8F0',
                      textTransform: 'uppercase',
                    }}
                  >
                    {course.status}
                  </span>
                )}
              </div>

              <h1 className={styles.title}>{course.title}</h1>
              {course.shortDescription && <p className={styles.desc}>{course.shortDescription}</p>}

              <div className={styles.metaRow}>
                <span className="tag tag-blue">{course.domain}</span>
                {categoryLabel && <span className="tag tag-violet">{categoryLabel}</span>}
                {course.mode && <span className="tag tag-cyan">{course.mode.toUpperCase()}</span>}
                {course.hours && <span className="tag tag-blue">{course.hours} Hours</span>}
              </div>

              {course.trainer && (
                <div style={{ marginTop: '1.25rem', padding: '0.65rem 1rem', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>👨‍🏫 Lead Trainer / Specialist:</span>
                  <strong style={{ color: '#FFFFFF' }}>{course.trainer}</strong>
                </div>
              )}
            </div>

            {/* Official Training Poster & Lightbox */}
            <div className={styles.heroVisual}>
              <CoursePoster course={course} />
            </div>
          </div>
        </div>
      </section>

      {/* Course Detail Body */}
      <section className="section" style={{ paddingTop: '3rem' }}>
        <div className="container">
          <div className={styles.bodyGrid}>
            {/* Left Main Details */}
            <div className={styles.leftCol}>
              {/* Overview / Learn */}
              {Array.isArray(course.learn) && course.learn.filter(Boolean).length > 0 && (
                <GlassCard className={styles.detailCard} padding="lg">
                  <h3 className={styles.cardTitle}>What You'll Learn &amp; Master</h3>
                  <ul className={styles.list}>
                    {course.learn.filter(Boolean).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </GlassCard>
              )}

              {/* Modules Breakdown */}
              {((Array.isArray(course.modules) && course.modules.length > 0) || syllabusPdf) && (
                <GlassCard className={styles.detailCard} padding="lg">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: Array.isArray(course.modules) && course.modules.length > 0 ? '1.25rem' : 0 }}>
                    <h3 className={styles.cardTitle} style={{ margin: 0 }}>Structured Syllabus &amp; Modules</h3>
                    {syllabusPdf && (
                      <a
                        href={syllabusPdf.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={syllabusPdf.name || `${course.title}-Syllabus.pdf`}
                        className="btn btn-secondary"
                        style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
                      >
                        <span>📄</span> View / Download Syllabus (PDF)
                      </a>
                    )}
                  </div>
                  {Array.isArray(course.modules) && course.modules.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      {course.modules.map((item, idx) => {
                        const rawTitle = typeof item === 'object' && item !== null ? item.title : String(item || '');
                        const desc = typeof item === 'object' && item !== null ? item.description : null;
                        const cleanTitle = (rawTitle || '').replace(/^Module\s*\d+\s*:\s*/i, '').trim();

                        return (
                          <div
                            key={idx}
                            style={{
                              background: '#F8FAFC',
                              border: '1px solid #E2E8F0',
                              borderRadius: '10px',
                              padding: '1rem 1.15rem',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.55rem', marginBottom: desc ? '0.45rem' : 0, flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  background: '#EFF6FF',
                                  color: '#1D4ED8',
                                  fontWeight: 700,
                                  fontSize: '0.78rem',
                                  padding: '0.2rem 0.55rem',
                                  borderRadius: '6px',
                                  border: '1px solid #BFDBFE',
                                  flexShrink: 0,
                                }}
                              >
                                Module {idx + 1}
                              </span>
                              <span style={{ fontWeight: 600, color: '#0F172A', fontSize: '0.98rem' }}>
                                {cleanTitle}
                              </span>
                            </div>
                            {desc && (
                              <div
                                style={{
                                  color: '#475467',
                                  fontSize: '0.88rem',
                                  lineHeight: 1.65,
                                  whiteSpace: 'pre-line',
                                  marginTop: '0.35rem',
                                  paddingLeft: '0.15rem',
                                }}
                              >
                                {desc}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </GlassCard>
              )}

              {/* Salient Features */}
              {Array.isArray(course.features) && course.features.filter(Boolean).length > 0 && (
                <GlassCard className={styles.detailCard} padding="lg">
                  <h3 className={styles.cardTitle}>Key Program Highlights</h3>
                  <ul className={styles.list}>
                    {course.features.filter(Boolean).map((item, idx) => (
                      <li key={idx}>⚡ {item}</li>
                    ))}
                  </ul>
                </GlassCard>
              )}
            </div>

            {/* Right Column: Enrollment Info Panel */}
            <div className={styles.rightCol}>
              <GlassCard glow className={styles.enrollPanel} padding="lg">
                <h3 className={styles.panelTitle}>Program Information</h3>

                <div className={styles.panelInfoList}>
                  {course.hours && (
                    <div className={styles.panelInfoItem}>
                      <span className={styles.infoLabel}>Duration</span>
                      <span className={styles.infoVal}>{course.hours} Hours</span>
                    </div>
                  )}

                  {course.mode && (
                    <div className={styles.panelInfoItem}>
                      <span className={styles.infoLabel}>Delivery Mode</span>
                      <span className={styles.infoVal} style={{ textTransform: 'capitalize' }}>
                        {course.mode} Session
                      </span>
                    </div>
                  )}

                  {course.status && (
                    <div className={styles.panelInfoItem}>
                      <span className={styles.infoLabel}>Program Status</span>
                      <span className={styles.infoVal}>{course.status}</span>
                    </div>
                  )}

                  {course.hasCertification && (
                    <div className={styles.panelInfoItem}>
                      <span className={styles.infoLabel}>Certification</span>
                      <span className={styles.infoVal}>
                        {course.certificationText || 'Certificate of Completion'}
                      </span>
                    </div>
                  )}
                </div>

                {course.hasCoordinator && (
                  <div className={styles.coordinatorSection}>
                    <h4 className={styles.datesHeader}>Coordinator Info</h4>
                    {course.contactPerson && (
                      <p className={styles.coordVal}>
                        <strong>{course.contactPerson}</strong>
                      </p>
                    )}
                    {course.contactEmail && <p className={styles.coordSub}>{course.contactEmail}</p>}
                    {course.contactNumber && <p className={styles.coordSub}>Phone: {course.contactNumber}</p>}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setShowEnquiryModal(true)}
                    className={`btn btn-primary ${styles.ctaEnrollBtn}`}
                    style={{ textAlign: 'center', width: '100%' }}
                  >
                    💬 Enquire About This Course
                  </button>

                  {syllabusPdf && (
                    <a
                      href={syllabusPdf.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={syllabusPdf.name || `${course.title}-Syllabus.pdf`}
                      className="btn btn-secondary"
                      style={{
                        width: '100%',
                        padding: '0.75rem',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem',
                        textDecoration: 'none',
                        textAlign: 'center',
                      }}
                    >
                      📄 Download Syllabus (PDF)
                    </a>
                  )}

                  <Link
                    to="/courses"
                    className="btn btn-secondary"
                    style={{ width: '100%', padding: '0.75rem', fontWeight: 700, textAlign: 'center', textDecoration: 'none' }}
                  >
                    ← Browse All Courses
                  </Link>
                </div>
              </GlassCard>
            </div>
          </div>
        </div>
      </section>

      {/* Enquiry Modal */}
      <CourseEnquiryModal
        course={course}
        isOpen={showEnquiryModal}
        onClose={() => setShowEnquiryModal(false)}
      />
    </div>
  );
}
