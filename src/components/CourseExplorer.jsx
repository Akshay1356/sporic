import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  COURSE_DOMAINS,
  filterPublicCourses,
  sortPublicCourses,
} from '../services/courseService';
import { useCourses } from '../hooks/useCourses';
import CourseCard from './CourseCard';
import GlassCard from './GlassCard';
import styles from './CourseExplorer.module.css';

export default function CourseExplorer({ initialDomain = '' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramSearch = searchParams.get('search') || '';
  const paramDomain = searchParams.get('domain') || initialDomain || 'All';
  const paramCategory = searchParams.get('category') || 'All';

  const { allEligibleCourses, categories, loading, error, reload } = useCourses();

  const [search, setSearch] = useState(paramSearch);
  const [domain, setDomain] = useState(paramDomain);
  const [categoryFilter, setCategoryFilter] = useState(paramCategory);
  const [sortBy, setSortBy] = useState('title');

  // Sync state if URL search parameters change
  useEffect(() => {
    if (searchParams.get('search') !== null) {
      setSearch(searchParams.get('search'));
    }
    if (searchParams.get('domain') !== null) {
      setDomain(searchParams.get('domain'));
    }
    if (searchParams.get('category') !== null) {
      setCategoryFilter(searchParams.get('category'));
    }
  }, [searchParams]);

  const domainCategories = useMemo(() => {
    if (domain === 'All') return categories;
    const set = new Set(
      filterPublicCourses(allEligibleCourses, { domain })
        .map((c) => c.category)
        .filter(Boolean)
    );
    return categories.filter((c) => set.has(c));
  }, [allEligibleCourses, categories, domain]);

  const filtered = useMemo(() => {
    const matched = filterPublicCourses(allEligibleCourses, {
      query: search,
      domain: domain === 'All' ? '' : domain,
      category: categoryFilter === 'All' ? '' : categoryFilter,
    });

    return sortPublicCourses(matched, sortBy);
  }, [allEligibleCourses, search, domain, categoryFilter, sortBy]);

  const handleDomainSelect = (selectedDomain) => {
    setDomain(selectedDomain);
    setCategoryFilter('All');
    const newParams = new URLSearchParams(searchParams);
    if (selectedDomain === 'All') {
      newParams.delete('domain');
    } else {
      newParams.set('domain', selectedDomain);
    }
    newParams.delete('category');
    setSearchParams(newParams, { replace: true });
  };

  const handleCategorySelect = (selectedCategory) => {
    setCategoryFilter(selectedCategory);
    const newParams = new URLSearchParams(searchParams);
    if (selectedCategory === 'All') {
      newParams.delete('category');
    } else {
      newParams.set('category', selectedCategory);
    }
    setSearchParams(newParams, { replace: true });
  };

  const handleSearchChange = (val) => {
    setSearch(val);
    const newParams = new URLSearchParams(searchParams);
    if (!val) {
      newParams.delete('search');
    } else {
      newParams.set('search', val);
    }
    setSearchParams(newParams, { replace: true });
  };

  const clearFilters = () => {
    setSearch('');
    setDomain('All');
    setCategoryFilter('All');
    setSortBy('title');
    setSearchParams({}, { replace: true });
  };

  return (
    <div className={styles.explorer}>
      {/* Domain Quick Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        {['All', COURSE_DOMAINS.TECHNOLOGY, COURSE_DOMAINS.MANAGEMENT, COURSE_DOMAINS.LEADERSHIP].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handleDomainSelect(d)}
            style={{
              padding: '0.55rem 1.15rem',
              borderRadius: '9999px',
              fontSize: '0.85rem',
              fontWeight: '700',
              cursor: 'pointer',
              transition: 'all 0.2s',
              border: domain === d ? '1px solid #0B2A6F' : '1px solid #0B2A6F',
              background: domain === d ? 'linear-gradient(135deg, #071B4A 0%, #0B2A6F 100%)' : '#FFFFFF',
              color: domain === d ? '#FFFFFF' : '#0B2A6F',
              boxShadow: domain === d ? '0 6px 16px rgba(11, 42, 111, 0.28)' : '0 2px 6px rgba(11, 42, 111, 0.12)',
            }}
          >
            {d === 'All' ? '🌐 All Programs' : d}
          </button>
        ))}
      </div>

      {/* Controls Form Grid */}
      <GlassCard glow className={styles.controlsCard} padding="lg">
        <div className={styles.controlsGrid}>
          {/* Keyword Search */}
          <div className={styles.inputGroup} style={{ flex: '1 1 280px' }}>
            <label className={styles.label}>Search by Keyword, Title, Course ID, or Topic</label>
            <div className={styles.searchWrapper}>
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="e.g. Python, AI, Manufacturing, Management, TECH001..."
                className={styles.input}
              />
              {search && (
                <button onClick={() => handleSearchChange('')} className={styles.clearSearch} aria-label="Clear search">
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Category Filter (populated from GET /categories) */}
          <div className={styles.inputGroup}>
            <label className={styles.label}>Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => handleCategorySelect(e.target.value)}
              className={styles.select}
            >
              <option value="All">All Categories ({domainCategories.length})</option>
              {domainCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/^:\s*/, '').trim()}
                </option>
              ))}
            </select>
          </div>

          {/* Sorting */}
          <div className={styles.inputGroup}>
            <label className={styles.label}>Sort By</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className={styles.select}
            >
              <option value="title">Course Title (A-Z)</option>
              <option value="id">Course ID (A-Z)</option>
              <option value="duration-desc">Duration (High-Low)</option>
              <option value="duration-asc">Duration (Low-High)</option>
            </select>
          </div>

          {/* Reset Filters */}
          <div className={styles.clearBtnGroup}>
            <button onClick={clearFilters} className={`btn btn-secondary ${styles.clearBtn}`}>
              Reset Filters
            </button>
          </div>
        </div>
      </GlassCard>

      {/* Results Header */}
      <div className={styles.resultsHeader} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '1.5rem 0 1rem' }}>
        <span className={styles.countText} style={{ fontSize: '0.95rem', color: '#475569', fontWeight: '600' }}>
          {loading
            ? 'Loading available training programs...'
            : <>Showing <strong>{filtered.length}</strong> available training programs</>}
        </span>
        {search && (
          <span style={{ fontSize: '0.85rem', color: '#1D4ED8', fontWeight: '600' }}>
            Filtered by keyword: "<strong>{search}</strong>"
          </span>
        )}
      </div>

      {/* Loading / Backend Error / Grid */}
      {loading ? (
        <div className={styles.noResults} style={{ textAlign: 'center', padding: '3.5rem 1rem', background: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0' }}>
          <h3 style={{ fontSize: '1.2rem', color: '#0F172A', margin: '0 0 0.4rem' }}>Loading Course Catalog...</h3>
          <p style={{ color: '#64748B', margin: 0, fontSize: '0.9rem' }}>
            Fetching eligible training programs from the server.
          </p>
        </div>
      ) : error ? (
        <div className={styles.noResults} style={{ textAlign: 'center', padding: '3.5rem 1rem', background: '#FEF2F2', borderRadius: '16px', border: '1px solid #FCA5A5' }}>
          <h3 style={{ fontSize: '1.25rem', color: '#991B1B', margin: '0 0 0.5rem' }}>Unable to Load Courses</h3>
          <p style={{ color: '#7F1D1D', maxWidth: '480px', margin: '0 auto 1.25rem', fontSize: '0.9rem' }}>
            {error}
          </p>
          <button type="button" onClick={reload} className="btn btn-primary">
            Retry Connection
          </button>
        </div>
      ) : (
        <>
          {/* Courses Grid */}
          <motion.div layout className={styles.coursesGrid}>
            <AnimatePresence mode="popLayout">
              {filtered.map((course) => (
                <motion.div
                  layout
                  key={course.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.25 }}
                  className={styles.gridItem}
                >
                  <CourseCard course={course} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>

          {/* Empty State */}
          {filtered.length === 0 && (
            <div className={styles.noResults} style={{ textAlign: 'center', padding: '4rem 1rem', background: 'rgba(255, 255, 255, 0.7)', borderRadius: '16px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🔍</div>
              <h3 style={{ fontSize: '1.35rem', color: '#0F172A', margin: '0 0 0.5rem' }}>No courses found. Try a different search.</h3>
              <p style={{ color: '#64748B', maxWidth: '450px', margin: '0 auto 1.5rem', fontSize: '0.9rem' }}>
                We couldn't find any courses matching your current search or filter criteria. Try clearing your filters or searching another keyword.
              </p>
              <button onClick={clearFilters} className="btn btn-primary">
                Show All Courses
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
