import { useState, useEffect, useCallback } from 'react';
import {
  courseService,
  filterPublicCourses,
} from '../services/courseService';

export function useCourses({ domain = '' } = {}) {
  const [allEligibleCourses, setAllEligibleCourses] = useState([]);
  const [backendCategories, setBackendCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadCourses = useCallback(
    async ({ force = false } = {}) => {
      setLoading(true);
      setError(null);
      try {
        const [coursesList, categoriesList] = await Promise.all([
          courseService.fetchCourses({ force }),
          courseService.fetchCategories({ force }).catch(() => []),
        ]);
        setAllEligibleCourses(coursesList);
        setBackendCategories(categoriesList);
      } catch (err) {
        setError(err?.message || 'Unable to load courses from the server.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadCourses();
    const unsubscribe = courseService.subscribeCatalogUpdates(() => {
      loadCourses({ force: true });
    });
    return unsubscribe;
  }, [loadCourses]);

  const domainCourses = domain
    ? filterPublicCourses(allEligibleCourses, { domain })
    : allEligibleCourses;

  // Categories derived strictly from eligible (non-Coming Soon) courses, preserving backend ordering
  const eligibleCatSet = new Set(domainCourses.map((c) => c.category).filter(Boolean));
  const categories =
    backendCategories.length > 0 && !domain
      ? backendCategories.filter((c) => eligibleCatSet.has(c))
      : Array.from(eligibleCatSet).sort((a, b) => a.localeCompare(b));

  return {
    courses: domainCourses,
    allEligibleCourses,
    categories,
    loading,
    error,
    reload: () => loadCourses({ force: true }),
  };
}

export function useCourseDetails(courseId) {
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);

  const loadCourse = useCallback(
    async ({ force = false } = {}) => {
      if (!courseId) {
        setCourse(null);
        setNotFound(true);
        setLoading(false);
        return;
      }

      setLoading(true);
      setNotFound(false);
      setError(null);

      try {
        const fetched = await courseService.fetchCourseById(courseId, { force });
        setCourse(fetched);
      } catch (err) {
        setCourse(null);
        if (err?.status === 404 || err?.code === 'COURSE_NOT_FOUND') {
          setNotFound(true);
        } else {
          setError(err?.message || 'Unable to load course details from the server.');
        }
      } finally {
        setLoading(false);
      }
    },
    [courseId]
  );

  useEffect(() => {
    loadCourse();
    const cleanId = String(courseId || '').trim().toUpperCase();
    const unsubscribe = courseService.subscribeCatalogUpdates((event) => {
      if (!event?.courseId || event.courseId === cleanId) {
        loadCourse({ force: true });
      }
    });
    return unsubscribe;
  }, [loadCourse, courseId]);

  return {
    course,
    loading,
    notFound,
    error,
    reload: () => loadCourse({ force: true }),
  };
}
