// Centralized Live Backend Course Service & Data Adapter
// Authoritative source: Spring Boot REST API (/courses, /courses/{id}, /categories)
// - Excludes "Coming Soon" / "Upcoming" courses from public listings
// - Omits public pricing, fees, registration deadlines, and course/batch dates
// - Never falls back to legacy static mock courses on failure

import { authService, AuthApiError } from './authService.js';

export const COURSE_DOMAINS = Object.freeze({
  TECHNOLOGY: 'Technology',
  MANAGEMENT: 'Management',
  LEADERSHIP: 'Leadership & Personality',
});

export const COURSE_STATUS = Object.freeze({
  OPEN: 'Open for Registration',
  UPCOMING: 'Upcoming',
  COMING_SOON: 'Coming Soon',
  CLOSED: 'Registration Closed',
  COMPLETED: 'Completed',
});

export const ADMIN_COURSE_STATUSES = Object.freeze([
  COURSE_STATUS.OPEN,
  COURSE_STATUS.UPCOMING,
  COURSE_STATUS.CLOSED,
  COURSE_STATUS.COMPLETED,
]);

export const COURSE_MODES = Object.freeze(['online', 'offline', 'blended']);

export const COURSE_ID_REGEX = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;

export const COURSE_VALIDATION_LIMITS = Object.freeze({
  idMax: 32,
  titleMax: 200,
  shortDescriptionMax: 2000,
  categoryMax: 150,
  trainerMax: 200,
  imageMax: 2048,
  contactPersonMax: 150,
  contactEmailMax: 255,
  contactNumberMax: 40,
  keywordsMaxCount: 100,
  keywordMaxLen: 100,
  listMaxCount: 100,
  listItemMaxLen: 1000,
  modulesMaxCount: 100,
  moduleTitleMax: 200,
  moduleDescriptionMax: 2000,
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const DOMAIN_FALLBACK_IMAGES = Object.freeze({
  [COURSE_DOMAINS.TECHNOLOGY]: '/gallery/technology-bg.jpg',
  [COURSE_DOMAINS.MANAGEMENT]: '/gallery/management-bg.jpg',
  [COURSE_DOMAINS.LEADERSHIP]: '/gallery/leadership-bg.jpg',
});

const DEFAULT_INSTITUTIONAL_BG = '/vit_chennai_campus.jpg';

export function isComingSoonCourse(course) {
  const status = String(course?.status || '').trim();
  return /coming\s*soon|upcoming/i.test(status);
}

export function sanitizeCourseAssetUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  // Allow same-origin root-relative paths (disallow protocol-relative // or backslash)
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getDefaultCourseImage(domain) {
  return DOMAIN_FALLBACK_IMAGES[domain] || DEFAULT_INSTITUTIONAL_BG;
}

function normalizeTextArray(values) {
  if (!Array.isArray(values)) return [];
  return values
    .map((item) => String(item ?? '').trim())
    .filter(Boolean);
}

function normalizeModules(modules) {
  if (!Array.isArray(modules)) return [];
  return modules
    .map((mod) => {
      if (mod && typeof mod === 'object') {
        const title = String(mod.title ?? '').trim();
        const description = String(mod.description ?? '').trim();
        if (!title && !description) return null;
        return { title, description };
      }
      const title = String(mod ?? '').trim();
      return title ? { title, description: '' } : null;
    })
    .filter(Boolean);
}

export function normalizeBackendCourse(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const id = String(raw.id ?? raw.courseCode ?? '').trim();
  const title = String(raw.title ?? '').trim();
  const domain = String(raw.domain ?? '').trim();
  const category = String(raw.category ?? '').replace(/^:\s*/, '').trim();
  const mode = String(raw.mode ?? '').trim();
  const status = String(raw.status ?? '').trim();

  if (!id || !title) return null;

  const hoursNum = Number(raw.hours);
  const hours = Number.isFinite(hoursNum) && hoursNum > 0 ? hoursNum : null;

  const shortDescription =
    typeof raw.shortDescription === 'string' && raw.shortDescription.trim()
      ? raw.shortDescription.trim()
      : null;

  const trainer =
    typeof raw.trainer === 'string' && raw.trainer.trim() ? raw.trainer.trim() : null;

  const contactPerson =
    typeof raw.contactPerson === 'string' && raw.contactPerson.trim()
      ? raw.contactPerson.trim()
      : null;
  const contactEmail =
    typeof raw.contactEmail === 'string' && raw.contactEmail.trim()
      ? raw.contactEmail.trim()
      : null;
  const contactNumber =
    typeof raw.contactNumber === 'string' && raw.contactNumber.trim()
      ? raw.contactNumber.trim()
      : null;

  const keywords = normalizeTextArray(raw.keywords);
  const learn = normalizeTextArray(raw.learn);
  const modules = normalizeModules(raw.modules);
  const features = normalizeTextArray(raw.features);
  const hasCertification = features.some((item) =>
    /\bcertific(?:ate|ation)\s+of\s+completion\b/i.test(item)
  );
  const certificationText = hasCertification ? 'Certificate of Completion' : null;

  const safeImage = sanitizeCourseAssetUrl(raw.image) || getDefaultCourseImage(domain);

  let syllabusPdf = null;
  if (raw.syllabusPdf && typeof raw.syllabusPdf === 'object') {
    const safePdfUrl = sanitizeCourseAssetUrl(raw.syllabusPdf.url);
    if (safePdfUrl) {
      syllabusPdf = {
        url: safePdfUrl,
        name: String(raw.syllabusPdf.name || `${title}-Syllabus.pdf`).trim(),
        size: Number(raw.syllabusPdf.size) || 0,
      };
    }
  }

  return {
    id,
    title,
    shortDescription,
    domain,
    category,
    hours,
    mode,
    status,
    trainer,
    image: safeImage,
    hasCustomImage: Boolean(sanitizeCourseAssetUrl(raw.image)),
    contactPerson,
    contactEmail,
    contactNumber,
    hasCoordinator: Boolean(contactPerson || contactEmail || contactNumber),
    keywords,
    learn,
    modules,
    features,
    hasCertification,
    certificationText,
    syllabusPdf,
    // Public catalog explicitly withholds pricing, deadlines, and batch dates
    price: null,
    registrationDeadline: null,
    startDate: null,
    endDate: null,
    sessions: [],
  };
}

function normalizeOptionalString(val) {
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function normalizePriceNumber(rawPrice) {
  if (rawPrice === null || rawPrice === undefined || rawPrice === '') return 0;
  const num = Number(rawPrice);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function normalizeAdminSessions(sessions) {
  if (!Array.isArray(sessions)) return [];
  return sessions
    .filter((s) => s && typeof s === 'object' && Number.isInteger(Number(s.batch)) && Number(s.batch) > 0 && s.date)
    .map((s) => ({
      batch: Number(s.batch),
      date: String(s.date).trim(),
    }));
}

function normalizeAdminSyllabusPdf(rawPdf) {
  if (!rawPdf || typeof rawPdf !== 'object') return null;
  const url = normalizeOptionalString(rawPdf.url);
  const name = normalizeOptionalString(rawPdf.name);
  if (!url || !name) return null;
  const sizeNum = Number(rawPdf.size);
  return {
    url,
    name,
    size: Number.isFinite(sizeNum) && sizeNum >= 0 ? sizeNum : 0,
  };
}

/**
 * Normalizes a raw backend course record for Administrator CRUD without
 * scrubbing pricing, dates, sessions, raw category formatting, or custom media metadata.
 */
export function normalizeAdminCourse(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const id = String(raw.id ?? raw.courseCode ?? '').trim();
  const title = String(raw.title ?? '').trim();
  if (!id || !title) return null;

  const hoursNum = Number(raw.hours);
  const hours = Number.isInteger(hoursNum) && hoursNum > 0 ? hoursNum : 1;

  return {
    id,
    title,
    shortDescription: typeof raw.shortDescription === 'string' ? raw.shortDescription.trim() : '',
    domain: String(raw.domain ?? '').trim(),
    category: String(raw.category ?? '').trim(),
    hours,
    mode: String(raw.mode ?? 'online').trim().toLowerCase(),
    price: normalizePriceNumber(raw.price),
    status: String(raw.status ?? COURSE_STATUS.OPEN).trim(),
    registrationDeadline: normalizeOptionalString(raw.registrationDeadline),
    startDate: normalizeOptionalString(raw.startDate),
    endDate: normalizeOptionalString(raw.endDate),
    trainer: typeof raw.trainer === 'string' ? raw.trainer.trim() : '',
    image: normalizeOptionalString(raw.image),
    contactPerson: typeof raw.contactPerson === 'string' ? raw.contactPerson.trim() : '',
    contactEmail: typeof raw.contactEmail === 'string' ? raw.contactEmail.trim() : '',
    contactNumber: typeof raw.contactNumber === 'string' ? raw.contactNumber.trim() : '',
    keywords: normalizeTextArray(raw.keywords),
    learn: normalizeTextArray(raw.learn),
    modules: normalizeModules(raw.modules),
    features: normalizeTextArray(raw.features),
    sessions: normalizeAdminSessions(raw.sessions),
    syllabusPdf: normalizeAdminSyllabusPdf(raw.syllabusPdf),
  };
}

export function haveAdminCourseServerFieldsChanged(previousCourse, latestCourse) {
  const prev = normalizeAdminCourse(previousCourse);
  const latest = normalizeAdminCourse(latestCourse);
  if (!prev && !latest) return false;
  if (!prev || !latest) return true;
  return JSON.stringify(prev) !== JSON.stringify(latest);
}

function validateStringList(rawList, { fieldLabel, maxCount, maxLength }) {
  const list = Array.isArray(rawList) ? rawList : [];
  const cleaned = list.map((item) => String(item ?? '').trim()).filter(Boolean);
  if (cleaned.length > maxCount) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `${fieldLabel} cannot exceed ${maxCount} items.`
    );
  }
  for (const entry of cleaned) {
    if (entry.length > maxLength) {
      throw new AuthApiError(
        400,
        'VALIDATION_ERROR',
        `Each ${fieldLabel} entry cannot exceed ${maxLength} characters.`
      );
    }
  }
  return cleaned;
}

function validateAdminModules(rawModules) {
  const list = Array.isArray(rawModules) ? rawModules : [];
  const result = [];
  for (const item of list) {
    if (item && typeof item === 'object') {
      const title = String(item.title ?? '').trim();
      const description = typeof item.description === 'string' ? item.description.trim() : '';
      if (!title && !description) continue;
      if (!title) {
        throw new AuthApiError(
          400,
          'VALIDATION_ERROR',
          'Every curriculum module must include a non-blank title.'
        );
      }
      if (title.length > COURSE_VALIDATION_LIMITS.moduleTitleMax) {
        throw new AuthApiError(
          400,
          'VALIDATION_ERROR',
          `Module titles cannot exceed ${COURSE_VALIDATION_LIMITS.moduleTitleMax} characters.`
        );
      }
      if (description.length > COURSE_VALIDATION_LIMITS.moduleDescriptionMax) {
        throw new AuthApiError(
          400,
          'VALIDATION_ERROR',
          `Module descriptions cannot exceed ${COURSE_VALIDATION_LIMITS.moduleDescriptionMax} characters.`
        );
      }
      result.push({ title, description });
    } else {
      const title = String(item ?? '').trim();
      if (!title) continue;
      if (title.length > COURSE_VALIDATION_LIMITS.moduleTitleMax) {
        throw new AuthApiError(
          400,
          'VALIDATION_ERROR',
          `Module titles cannot exceed ${COURSE_VALIDATION_LIMITS.moduleTitleMax} characters.`
        );
      }
      result.push({ title, description: '' });
    }
  }
  if (result.length > COURSE_VALIDATION_LIMITS.modulesMaxCount) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Modules cannot exceed ${COURSE_VALIDATION_LIMITS.modulesMaxCount} items.`
    );
  }
  return result;
}

function validateAndBuildAdminCoursePayload(formValues, { isEdit = false, originalCourse = null } = {}) {
  const values = formValues && typeof formValues === 'object' ? formValues : {};
  const allowedDomains = Object.values(COURSE_DOMAINS);

  let cleanId;
  if (!isEdit) {
    cleanId = String(values.id ?? '').trim().toUpperCase();
    if (!COURSE_ID_REGEX.test(cleanId)) {
      throw new AuthApiError(
        400,
        'VALIDATION_ERROR',
        'Course ID is required (1-32 uppercase letters, digits, hyphens, or underscores, starting with a letter or digit).'
      );
    }
  } else {
    cleanId = String(originalCourse?.id ?? values.id ?? '').trim();
    if (!cleanId) {
      throw new AuthApiError(400, 'VALIDATION_ERROR', 'Course ID is missing for update.');
    }
  }

  const title = String(values.title ?? '').trim();
  if (!title || title.length > COURSE_VALIDATION_LIMITS.titleMax) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Course title is required and must be at most ${COURSE_VALIDATION_LIMITS.titleMax} characters.`
    );
  }

  const domain = String(values.domain ?? '').trim();
  if (!allowedDomains.includes(domain)) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Domain must be one of: ${allowedDomains.join(', ')}.`
    );
  }

  const category = String(values.category ?? '').trim();
  if (!category || category.length > COURSE_VALIDATION_LIMITS.categoryMax) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Category is required and must be at most ${COURSE_VALIDATION_LIMITS.categoryMax} characters.`
    );
  }

  const parsedHours = Number(values.hours);
  if (!Number.isInteger(parsedHours) || parsedHours <= 0) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      'Training hours must be a positive whole number.'
    );
  }

  const mode = String(values.mode ?? '').trim().toLowerCase();
  if (!COURSE_MODES.includes(mode)) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Delivery mode must be one of: ${COURSE_MODES.join(', ')}.`
    );
  }

  const status = String(values.status ?? '').trim();
  if (!ADMIN_COURSE_STATUSES.includes(status)) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Course status must be one of: ${ADMIN_COURSE_STATUSES.join(', ')}.`
    );
  }

  const shortDescription = normalizeOptionalString(values.shortDescription);
  if (shortDescription && shortDescription.length > COURSE_VALIDATION_LIMITS.shortDescriptionMax) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Short description cannot exceed ${COURSE_VALIDATION_LIMITS.shortDescriptionMax} characters.`
    );
  }

  const trainer = normalizeOptionalString(values.trainer);
  if (trainer && trainer.length > COURSE_VALIDATION_LIMITS.trainerMax) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Trainer name cannot exceed ${COURSE_VALIDATION_LIMITS.trainerMax} characters.`
    );
  }

  const contactPerson = normalizeOptionalString(values.contactPerson);
  if (contactPerson && contactPerson.length > COURSE_VALIDATION_LIMITS.contactPersonMax) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Contact person cannot exceed ${COURSE_VALIDATION_LIMITS.contactPersonMax} characters.`
    );
  }

  const contactEmail = normalizeOptionalString(values.contactEmail);
  if (contactEmail) {
    if (contactEmail.length > COURSE_VALIDATION_LIMITS.contactEmailMax || !EMAIL_PATTERN.test(contactEmail)) {
      throw new AuthApiError(
        400,
        'VALIDATION_ERROR',
        'Coordinator email must be a valid email address.'
      );
    }
  }

  const contactNumber = normalizeOptionalString(values.contactNumber);
  if (contactNumber && contactNumber.length > COURSE_VALIDATION_LIMITS.contactNumberMax) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      `Contact number cannot exceed ${COURSE_VALIDATION_LIMITS.contactNumberMax} characters.`
    );
  }

  const rawPrice =
    values.price !== undefined
      ? values.price
      : isEdit && originalCourse
        ? originalCourse.price
        : 0;
  const priceNum = rawPrice === null || rawPrice === '' ? 0 : Number(rawPrice);
  if (!Number.isFinite(priceNum) || priceNum < 0) {
    throw new AuthApiError(400, 'VALIDATION_ERROR', 'Course price must be zero or a positive amount.');
  }
  const price = Math.round(priceNum * 100) / 100;

  const registrationDeadline =
    values.registrationDeadline !== undefined
      ? normalizeOptionalString(values.registrationDeadline)
      : isEdit
        ? normalizeOptionalString(originalCourse?.registrationDeadline)
        : null;
  const startDate =
    values.startDate !== undefined
      ? normalizeOptionalString(values.startDate)
      : isEdit
        ? normalizeOptionalString(originalCourse?.startDate)
        : null;
  const endDate =
    values.endDate !== undefined
      ? normalizeOptionalString(values.endDate)
      : isEdit
        ? normalizeOptionalString(originalCourse?.endDate)
        : null;

  for (const [label, dateVal] of [
    ['Registration deadline', registrationDeadline],
    ['Start date', startDate],
    ['End date', endDate],
  ]) {
    if (dateVal && !ISO_DATE_PATTERN.test(dateVal)) {
      throw new AuthApiError(400, 'VALIDATION_ERROR', `${label} must be in YYYY-MM-DD format.`);
    }
  }
  if (registrationDeadline && startDate && registrationDeadline > startDate) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      'Registration deadline must be on or before start date.'
    );
  }
  if (startDate && endDate && endDate < startDate) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      'End date must be on or after start date.'
    );
  }

  const rawImage =
    values.image !== undefined
      ? normalizeOptionalString(values.image)
      : isEdit
        ? normalizeOptionalString(originalCourse?.image)
        : null;
  if (rawImage) {
    if (/^data:/i.test(rawImage)) {
      throw new AuthApiError(
        400,
        'VALIDATION_ERROR',
        'Base64 inline image uploads are not supported.'
      );
    }
    if (rawImage.length > COURSE_VALIDATION_LIMITS.imageMax) {
      throw new AuthApiError(
        400,
        'VALIDATION_ERROR',
        `Image URL cannot exceed ${COURSE_VALIDATION_LIMITS.imageMax} characters.`
      );
    }
  }

  const rawSyllabusPdf =
    values.syllabusPdf !== undefined
      ? normalizeAdminSyllabusPdf(values.syllabusPdf)
      : isEdit
        ? normalizeAdminSyllabusPdf(originalCourse?.syllabusPdf)
        : null;

  const rawSessions =
    values.sessions !== undefined
      ? normalizeAdminSessions(values.sessions)
      : isEdit
        ? normalizeAdminSessions(originalCourse?.sessions)
        : [];

  const keywords = validateStringList(values.keywords, {
    fieldLabel: 'Keywords',
    maxCount: COURSE_VALIDATION_LIMITS.keywordsMaxCount,
    maxLength: COURSE_VALIDATION_LIMITS.keywordMaxLen,
  });
  const learn = validateStringList(values.learn, {
    fieldLabel: 'Learning outcomes',
    maxCount: COURSE_VALIDATION_LIMITS.listMaxCount,
    maxLength: COURSE_VALIDATION_LIMITS.listItemMaxLen,
  });
  const features = validateStringList(values.features, {
    fieldLabel: 'Features',
    maxCount: COURSE_VALIDATION_LIMITS.listMaxCount,
    maxLength: COURSE_VALIDATION_LIMITS.listItemMaxLen,
  });
  const modules = validateAdminModules(values.modules);

  const payload = {
    title,
    shortDescription,
    domain,
    category,
    hours: parsedHours,
    mode,
    price,
    status,
    registrationDeadline,
    startDate,
    endDate,
    trainer,
    image: rawImage,
    contactPerson,
    contactEmail,
    contactNumber,
    keywords,
    learn,
    modules,
    features,
    sessions: rawSessions,
    syllabusPdf: rawSyllabusPdf,
  };

  if (!isEdit) {
    payload.id = cleanId;
  }

  return payload;
}

export function buildAdminCreateCoursePayload(formValues) {
  return validateAndBuildAdminCoursePayload(formValues, { isEdit: false });
}

export function buildAdminUpdateCoursePayload(formValues, originalCourse) {
  if (!originalCourse || typeof originalCourse !== 'object' || !originalCourse.id) {
    throw new AuthApiError(
      400,
      'VALIDATION_ERROR',
      'Authoritative backend course data is required before saving edits.'
    );
  }
  return validateAndBuildAdminCoursePayload(formValues, { isEdit: true, originalCourse });
}

export function filterPublicCourses(
  coursesList,
  { query = '', domain = '', category = '', status = '', mode = '' } = {}
) {
  if (!Array.isArray(coursesList)) return [];

  const q = String(query || '').trim().toLowerCase();
  const cleanDomain = String(domain || '').trim();
  const cleanCategory = String(category || '').trim();
  const cleanStatus = String(status || '').trim();
  const cleanMode = String(mode || '').trim().toLowerCase();

  return coursesList.filter((course) => {
    if (!course || isComingSoonCourse(course)) return false;
    if (cleanDomain && course.domain !== cleanDomain) return false;
    if (cleanCategory && course.category !== cleanCategory) return false;
    if (cleanStatus && course.status !== cleanStatus) return false;
    if (cleanMode && String(course.mode || '').toLowerCase() !== cleanMode) return false;

    if (!q) return true;

    const haystacks = [
      course.id,
      course.title,
      course.shortDescription,
      course.domain,
      course.category,
      course.trainer,
      ...(course.keywords || []),
      ...(course.learn || []),
      ...(course.modules || []).map((m) => m.title),
    ];

    return haystacks.some((val) => val && String(val).toLowerCase().includes(q));
  });
}

export function sortPublicCourses(coursesList, sortBy = 'title') {
  const copy = Array.isArray(coursesList) ? [...coursesList] : [];
  if (sortBy === 'id') {
    return copy.sort((a, b) => a.id.localeCompare(b.id));
  }
  if (sortBy === 'duration' || sortBy === 'duration-desc') {
    return copy.sort((a, b) => (b.hours || 0) - (a.hours || 0) || a.title.localeCompare(b.title));
  }
  if (sortBy === 'duration-asc') {
    return copy.sort((a, b) => (a.hours || 0) - (b.hours || 0) || a.title.localeCompare(b.title));
  }
  return copy.sort((a, b) => a.title.localeCompare(b.title));
}

export function createCourseService({
  requestImpl = (endpoint, options) => authService.authorizedRequest(endpoint, options),
} = {}) {
  let cacheEpoch = 0;
  let cachedCourses = null;
  let cachedCategories = null;
  let cachedAdminCourses = null;
  let inFlightCourses = null;
  let inFlightCategories = null;
  let inFlightAdminCourses = null;
  const courseDetailCache = new Map();
  const adminCourseDetailCache = new Map();
  const catalogListeners = new Set();

  function notifyCatalogUpdates(event) {
    for (const listener of catalogListeners) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  function subscribeCatalogUpdates(listener) {
    catalogListeners.add(listener);
    return () => {
      catalogListeners.delete(listener);
    };
  }

  function resetCache() {
    cacheEpoch += 1;
    cachedCourses = null;
    cachedCategories = null;
    cachedAdminCourses = null;
    inFlightCourses = null;
    inFlightCategories = null;
    inFlightAdminCourses = null;
    courseDetailCache.clear();
    adminCourseDetailCache.clear();
  }

  async function fetchCourses({ force = false } = {}) {
    if (!force && Array.isArray(cachedCourses)) {
      return cachedCourses;
    }
    if (!force && inFlightCourses) {
      return inFlightCourses;
    }

    const requestEpoch = cacheEpoch;
    inFlightCourses = (async () => {
      try {
        const payload = await requestImpl('/courses', { method: 'GET' });
        const rawList = Array.isArray(payload?.data) ? payload.data : null;
        if (!rawList) {
          throw new AuthApiError(500, 'INVALID_COURSE_RESPONSE', 'Course catalog response was invalid.');
        }

        const eligible = rawList
          .map(normalizeBackendCourse)
          .filter((course) => course && !isComingSoonCourse(course));

        if (requestEpoch === cacheEpoch) {
          cachedCourses = eligible;
        }
        return eligible;
      } finally {
        inFlightCourses = null;
      }
    })();

    return inFlightCourses;
  }

  async function fetchCourseById(courseId, { force = false } = {}) {
    const cleanId = String(courseId || '').trim().toUpperCase();
    if (!cleanId) {
      throw new AuthApiError(400, 'VALIDATION_ERROR', 'Course ID is required.');
    }

    if (!force && courseDetailCache.has(cleanId)) {
      return courseDetailCache.get(cleanId);
    }

    const requestEpoch = cacheEpoch;
    const payload = await requestImpl(`/courses/${encodeURIComponent(cleanId)}`, { method: 'GET' });
    const normalized = normalizeBackendCourse(payload?.data);

    if (!normalized || isComingSoonCourse(normalized)) {
      throw new AuthApiError(404, 'COURSE_NOT_FOUND', 'Course was not found.');
    }

    if (requestEpoch === cacheEpoch) {
      courseDetailCache.set(cleanId, normalized);
    }
    return normalized;
  }

  async function fetchCategories({ domain = '', force = false } = {}) {
    const cleanDomain = String(domain || '').trim();
    if (!cleanDomain && !force && Array.isArray(cachedCategories)) {
      return cachedCategories;
    }
    if (!cleanDomain && !force && inFlightCategories) {
      return inFlightCategories;
    }

    const requestEpoch = cacheEpoch;
    const load = async () => {
      const endpoint = cleanDomain
        ? `/categories?domain=${encodeURIComponent(cleanDomain)}`
        : '/categories';
      const payload = await requestImpl(endpoint, { method: 'GET' });
      const rawCats = Array.isArray(payload?.data) ? payload.data : null;
      if (!rawCats) {
        throw new AuthApiError(500, 'INVALID_CATEGORY_RESPONSE', 'Course categories response was invalid.');
      }
      const normalized = Array.from(
        new Set(
          rawCats
            .map((c) => String(c ?? '').replace(/^:\s*/, '').trim())
            .filter(Boolean)
        )
      );

      if (!cleanDomain && requestEpoch === cacheEpoch) {
        cachedCategories = normalized;
      }
      return normalized;
    };

    if (!cleanDomain) {
      inFlightCategories = load().finally(() => {
        inFlightCategories = null;
      });
      return inFlightCategories;
    }

    return load();
  }

  async function fetchAdminCourses({ force = false } = {}) {
    if (!force && Array.isArray(cachedAdminCourses)) {
      return cachedAdminCourses;
    }
    if (!force && inFlightAdminCourses) {
      return inFlightAdminCourses;
    }

    const requestEpoch = cacheEpoch;
    inFlightAdminCourses = (async () => {
      try {
        const payload = await requestImpl('/courses', { method: 'GET' });
        const rawList = Array.isArray(payload?.data) ? payload.data : null;
        if (!rawList) {
          throw new AuthApiError(500, 'INVALID_COURSE_RESPONSE', 'Course catalog response was invalid.');
        }

        const adminCourses = rawList.map(normalizeAdminCourse).filter(Boolean);
        if (requestEpoch === cacheEpoch) {
          cachedAdminCourses = adminCourses;
        }
        return adminCourses;
      } finally {
        inFlightAdminCourses = null;
      }
    })();

    return inFlightAdminCourses;
  }

  async function fetchAdminCourseById(courseId, { force = false } = {}) {
    const cleanId = String(courseId || '').trim().toUpperCase();
    if (!cleanId) {
      throw new AuthApiError(400, 'VALIDATION_ERROR', 'Course ID is required.');
    }

    if (!force && adminCourseDetailCache.has(cleanId)) {
      return adminCourseDetailCache.get(cleanId);
    }

    const requestEpoch = cacheEpoch;
    const payload = await requestImpl(`/courses/${encodeURIComponent(cleanId)}`, { method: 'GET' });
    const normalized = normalizeAdminCourse(payload?.data);

    if (!normalized) {
      throw new AuthApiError(404, 'COURSE_NOT_FOUND', 'Course was not found.');
    }

    if (requestEpoch === cacheEpoch) {
      adminCourseDetailCache.set(cleanId, normalized);
    }
    return normalized;
  }

  async function createAdminCourse(formValues) {
    const requestPayload = buildAdminCreateCoursePayload(formValues);
    const responsePayload = await requestImpl('/courses', {
      method: 'POST',
      body: JSON.stringify(requestPayload),
    });

    const created = normalizeAdminCourse(responsePayload?.data);
    if (!created) {
      throw new AuthApiError(500, 'INVALID_COURSE_RESPONSE', 'Created course response was incomplete.');
    }

    resetCache();
    notifyCatalogUpdates({ type: 'created', courseId: created.id, course: created });
    return created;
  }

  async function updateAdminCourse(courseId, formValues, originalCourse = null) {
    const cleanId = String(courseId || '').trim().toUpperCase();
    if (!cleanId) {
      throw new AuthApiError(400, 'VALIDATION_ERROR', 'Course ID is required.');
    }

    const requestPayload = buildAdminUpdateCoursePayload(
      formValues,
      originalCourse || { id: cleanId }
    );
    const responsePayload = await requestImpl(`/courses/${encodeURIComponent(cleanId)}`, {
      method: 'PUT',
      body: JSON.stringify(requestPayload),
    });

    const updated = normalizeAdminCourse(responsePayload?.data);
    if (!updated) {
      throw new AuthApiError(500, 'INVALID_COURSE_RESPONSE', 'Updated course response was incomplete.');
    }

    resetCache();
    notifyCatalogUpdates({ type: 'updated', courseId: updated.id, course: updated });
    return updated;
  }

  async function deleteAdminCourse(courseId) {
    const cleanId = String(courseId || '').trim().toUpperCase();
    if (!cleanId) {
      throw new AuthApiError(400, 'VALIDATION_ERROR', 'Course ID is required.');
    }

    const responsePayload = await requestImpl(`/courses/${encodeURIComponent(cleanId)}`, {
      method: 'DELETE',
    });

    const deletedData = responsePayload?.data || { id: cleanId, deleted: true };
    resetCache();
    notifyCatalogUpdates({ type: 'deleted', courseId: cleanId });
    return {
      id: String(deletedData.id || cleanId).trim(),
      deleted: Boolean(deletedData.deleted ?? true),
    };
  }

  return {
    resetCache,
    subscribeCatalogUpdates,
    fetchCourses,
    fetchCourseById,
    fetchCategories,
    fetchAdminCourses,
    fetchAdminCourseById,
    createAdminCourse,
    updateAdminCourse,
    deleteAdminCourse,
  };
}

export const courseService = createCourseService();
export default courseService;
