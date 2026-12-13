import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { filterPublicCourses, sortPublicCourses } from '../services/courseService';
import { useCourses } from '../hooks/useCourses';
import CourseCard from './CourseCard';
import styles from '../pages/Courses.module.css';

export default function DomainCourseCatalog({
  domain,
  sectionLabel,
  title,
  subtitle,
  searchPlaceholder,
  countNoun,
}) {
  const { courses: domainCourses, loading, error, reload } = useCourses({ domain });
  const [selectedSubcategory, setSelectedSubcategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const subcategories = useMemo(() => {
    const cats = new Set(domainCourses.map((c) => c.category).filter(Boolean));
    return ['All', ...Array.from(cats).sort((a, b) => a.localeCompare(b))];
  }, [domainCourses]);

  const filteredCourses = useMemo(() => {
    const matched = filterPublicCourses(domainCourses, {
      domain,
      category: selectedSubcategory === 'All' ? '' : selectedSubcategory,
      query: searchQuery,
    });
    return sortPublicCourses(matched, 'title');
  }, [domainCourses, domain, selectedSubcategory, searchQuery]);

  return (
    <div className={styles.coursesPage}>
      {/* Institutional Top Banner */}
      <section className={styles.banner}>
        <div className="grid-bg" style={{ opacity: 0.5 }} />
        <div className="container">
          <span className="section-label">{sectionLabel}</span>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
      </section>

      {/* Main Content Area */}
      <section className="section" style={{ paddingTop: '2.5rem', paddingBottom: '4.5rem' }}>
        <div className="container">
          {/* Filter & Search Bar */}
          <div style={{ marginBottom: '2.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              {/* Search Box */}
              <div style={{ flex: 1, minWidth: '280px', maxWidth: '480px', position: 'relative' }}>
                <input
                  type="text"
                  placeholder={searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.8rem 1.25rem',
                    borderRadius: '8px',
                    border: '1.5px solid #D0D5DD',
                    fontSize: '0.925rem',
                    outline: 'none',
                    background: '#FFFFFF',
                    color: '#101828',
                  }}
                />
              </div>

              {/* Count Indicator */}
              <div style={{ fontSize: '0.9rem', color: '#0B2A6F', fontWeight: '700', background: '#EFF6FF', padding: '0.6rem 1.1rem', borderRadius: '8px', border: '1px solid #DBEAFE' }}>
                {loading
                  ? `Loading ${countNoun}...`
                  : `Showing ${filteredCourses.length} of ${domainCourses.length} ${countNoun}`}
              </div>
            </div>

            {/* Subcategory Pills */}
            {!loading && !error && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.5rem' }}>
                {subcategories.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSelectedSubcategory(sub)}
                    style={{
                      padding: '0.5rem 1rem',
                      borderRadius: '20px',
                      fontSize: '0.825rem',
                      fontWeight: '600',
                      border: selectedSubcategory === sub ? '1px solid #0B2A6F' : '1px solid #E4E7EC',
                      background: selectedSubcategory === sub ? '#0B2A6F' : '#FFFFFF',
                      color: selectedSubcategory === sub ? '#FFFFFF' : '#344054',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {sub === 'All' ? 'All' : sub.replace(/^:\s*/, '').trim()}
                  </button>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem 1rem', background: '#FFFFFF', borderRadius: '12px', border: '1px solid #E4E7EC' }}>
              <h3 style={{ fontSize: '1.2rem', color: '#101828', marginBottom: '0.5rem' }}>Loading {countNoun}...</h3>
              <p style={{ color: '#667085', fontSize: '0.95rem', margin: 0 }}>Fetching live catalog programs from the server.</p>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '4rem 1rem', background: '#FEF2F2', borderRadius: '12px', border: '1px solid #FCA5A5' }}>
              <h3 style={{ fontSize: '1.25rem', color: '#991B1B', marginBottom: '0.5rem' }}>Unable to Load {countNoun}</h3>
              <p style={{ color: '#7F1D1D', fontSize: '0.95rem', marginBottom: '1rem' }}>{error}</p>
              <button type="button" onClick={reload} className="btn btn-primary">
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {/* Courses Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                  gap: '1.75rem',
                }}
              >
                {filteredCourses.map((course, idx) => (
                  <motion.div
                    key={course.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: Math.min(idx, 8) * 0.04 }}
                  >
                    <CourseCard course={course} />
                  </motion.div>
                ))}
              </div>

              {filteredCourses.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 1rem', background: '#FFFFFF', borderRadius: '12px', border: '1px solid #E4E7EC' }}>
                  <h3 style={{ fontSize: '1.25rem', color: '#101828', marginBottom: '0.5rem' }}>No Courses Found</h3>
                  <p style={{ color: '#667085', fontSize: '0.95rem' }}>
                    Try clearing your search query or choosing another subcategory.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubcategory('All');
                      setSearchQuery('');
                    }}
                    className="btn btn-primary"
                    style={{ marginTop: '1rem' }}
                  >
                    Reset Filters
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
