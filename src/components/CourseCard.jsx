import { useState } from 'react';
import { Link } from 'react-router-dom';
import GlassCard from './GlassCard';
import CourseEnquiryModal from './CourseEnquiryModal';
import { COURSE_STATUS, getDefaultCourseImage } from '../services/courseService';
import styles from './CourseCard.module.css';

export default function CourseCard({ course }) {
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);

  const getStatusPill = () => {
    if (course.status === COURSE_STATUS.OPEN) {
      return <span className={styles.statusPillOpen}>Open for Reg</span>;
    }
    if (course.status === COURSE_STATUS.COMPLETED) {
      return <span className={styles.statusPillClosed}>Completed</span>;
    }
    return <span className={styles.statusPillClosed}>{course.status || 'Closed'}</span>;
  };

  const courseImage = course?.image || getDefaultCourseImage(course?.domain);
  const categoryLabel = String(course?.category || '').replace(/^:\s*/, '').trim() || 'Program';

  return (
    <>
      <GlassCard className={styles.courseCard} glow padding="md" hover>
        {/* Course Topic Visual with Status Badge */}
        <Link to={`/courses/${course.id}`} className={styles.visualPlaceholder} title={`View details for ${course.title}`}>
          <img src={courseImage} alt={course.title} className={styles.courseImg} loading="lazy" />
          <div className={styles.visualOverlay}>
            <div className={styles.badgeWrap}>
              <span className="tag tag-cyan" style={{ fontSize: '0.68rem', fontWeight: '800' }}>
                {course.id}
              </span>
              {getStatusPill()}
            </div>

            <div className={styles.bottomVisualRow}>
              <span style={{ fontSize: '0.65rem', color: '#38BDF8', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {course.domain}
              </span>
              {course.mode && (
                <span style={{ fontSize: '0.68rem', color: '#FFFFFF', fontWeight: '700', textTransform: 'uppercase' }}>
                  {course.mode}
                </span>
              )}
            </div>
          </div>
        </Link>

        <div className={styles.cardBody}>
          <div className={styles.categoryRow}>
            <div className={styles.category}>{categoryLabel}</div>
          </div>

          <h3 className={styles.title} title={course.title}>
            <Link to={`/courses/${course.id}`} className={styles.titleLink}>
              {course.title}
            </Link>
          </h3>

          {course.shortDescription && <p className={styles.desc}>{course.shortDescription}</p>}

          {course.trainer && (
            <div className={styles.trainerInfo} title={course.trainer}>
              👨‍🏫 {course.trainer}
            </div>
          )}

          <div className={styles.footerRow}>
            {/* Meta Row: Hours & View Details */}
            <div className={styles.metaRow}>
              <div className={styles.hours}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: '4px' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{course.hours ? `${course.hours} Hours` : 'Self-paced'}</span>
              </div>

              <Link to={`/courses/${course.id}`} className={styles.detailsLink}>
                Details →
              </Link>
            </div>

            {/* Action Buttons: View Details and Enquire Now (no forced enrollment/checkout) */}
            <div className={styles.actionsGrid}>
              <Link
                to={`/courses/${course.id}`}
                className={styles.enrollBtn}
                title={`View details for ${course.title}`}
              >
                <span>View Details</span>
              </Link>

              {/* Right Action: Enquire Now (Independent) */}
              <button
                type="button"
                className={styles.enquireBtn}
                onClick={() => setShowEnquiryModal(true)}
                title="Send an inquiry about this course"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ marginRight: '3px' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                <span>Enquire Now</span>
              </button>
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Reusable Course Enquiry Modal */}
      <CourseEnquiryModal
        course={course}
        isOpen={showEnquiryModal}
        onClose={() => setShowEnquiryModal(false)}
      />
    </>
  );
}
