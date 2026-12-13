import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError } from './authService.js';
import {
  COURSE_DOMAINS,
  COURSE_STATUS,
  ADMIN_COURSE_STATUSES,
  COURSE_ID_REGEX,
  isComingSoonCourse,
  sanitizeCourseAssetUrl,
  normalizeBackendCourse,
  normalizeAdminCourse,
  haveAdminCourseServerFieldsChanged,
  buildAdminCreateCoursePayload,
  buildAdminUpdateCoursePayload,
  filterPublicCourses,
  sortPublicCourses,
  createCourseService,
} from './courseService.js';

test('normalizeBackendCourse unwraps fields cleanly without fabricating missing data and strips public prices/dates', () => {
  const normalized = normalizeBackendCourse({
    id: 'LEAD001',
    title: 'Supply Chain & Logistics Management',
    shortDescription: null,
    domain: 'Management',
    category: 'Unspecified',
    hours: 20,
    mode: 'online',
    price: 0,
    status: 'Completed',
    registrationDeadline: '2023-08-10',
    startDate: '2023-08-17',
    endDate: null,
    trainer: null,
    image: null,
    contactPerson: null,
    contactEmail: null,
    contactNumber: null,
    keywords: [],
    learn: [],
    modules: [{ title: 'Supply chain essentials', description: '' }],
    features: ['Case studies', 'Certificate of completion'],
    sessions: [{ batch: 1, date: '2023-08-17' }],
    syllabusPdf: null,
  });

  assert.equal(normalized.id, 'LEAD001');
  assert.equal(normalized.shortDescription, null);
  assert.equal(normalized.trainer, null);
  assert.equal(normalized.hasCoordinator, false);
  assert.equal(normalized.hasCertification, true);
  assert.equal(normalized.image, '/gallery/management-bg.jpg');
  assert.deepEqual(normalized.modules, [{ title: 'Supply chain essentials', description: '' }]);
  assert.equal(normalized.price, null);
  assert.equal(normalized.registrationDeadline, null);
  assert.equal(normalized.startDate, null);
  assert.equal(normalized.endDate, null);
  assert.deepEqual(normalized.sessions, []);
});

test('hasCertification is true only for explicit Certificate/Certification of Completion and false for generic Certification keywords', () => {
  const genericCert = normalizeBackendCourse({
    id: 'TECH039',
    title: 'Training for CAPM (Certified Associate in Project Management)',
    domain: 'Technology',
    category: 'Construction and Project Management',
    hours: 20,
    mode: 'online',
    status: 'Completed',
    features: ['Certification, Industry based training', 'Hands on training on software'],
    modules: [{ title: 'Terminologies', description: '' }],
    learn: ['Project Management'],
  });
  assert.equal(genericCert.hasCertification, false);
  assert.equal(genericCert.certificationText, null);

  const explicitCompletion = normalizeBackendCourse({
    id: 'PERS001',
    title: 'Leadership Transitions',
    domain: 'Leadership & Personality',
    category: 'Leadership',
    hours: 20,
    mode: 'online',
    status: 'Completed',
    features: ['Certification of Completion', 'Case-studies'],
    modules: [{ title: 'Leadership maturity', description: '' }],
    learn: ['Delegate effectively'],
  });
  assert.equal(explicitCompletion.hasCertification, true);
  assert.equal(explicitCompletion.certificationText, 'Certificate of Completion');

  const noCert = normalizeBackendCourse({
    id: 'PERS013',
    title: 'Stress Management Skills',
    domain: 'Leadership & Personality',
    category: 'Leadership for Competitive Advantage',
    hours: 20,
    mode: 'online',
    status: 'Completed',
    features: ['Expert instructors', 'Hands-on exercises'],
    modules: [{ title: 'Introduction', description: '' }],
    learn: ['Analytical thinking'],
  });
  assert.equal(noCert.hasCertification, false);
  assert.equal(noCert.certificationText, null);
  assert.equal(noCert.image, '/gallery/leadership-bg.jpg');
});

test('sanitizeCourseAssetUrl blocks unsafe javascript/data schemes and allows root-relative or https', () => {
  assert.equal(sanitizeCourseAssetUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeCourseAssetUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeCourseAssetUrl('//evil.example/img.png'), null);
  assert.equal(sanitizeCourseAssetUrl('/gallery/technology-bg.jpg'), '/gallery/technology-bg.jpg');
  assert.equal(sanitizeCourseAssetUrl('https://vit.ac.in/course.jpg'), 'https://vit.ac.in/course.jpg');
});

test('excludes Coming Soon / Upcoming courses while keeping Completed courses', async () => {
  const service = createCourseService({
    requestImpl: async (endpoint) => {
      if (endpoint === '/courses') {
        return {
          success: true,
          data: [
            { id: 'TECH001', title: '3D Printing', domain: COURSE_DOMAINS.TECHNOLOGY, category: 'Manufacturing', hours: 20, mode: 'online', status: COURSE_STATUS.COMPLETED, modules: [], features: [] },
            { id: 'SOON001', title: 'Hidden Future Course', domain: COURSE_DOMAINS.TECHNOLOGY, category: 'AI', hours: 10, mode: 'online', status: 'Coming Soon', modules: [], features: [] },
            { id: 'UP001', title: 'Upcoming Batch Course', domain: COURSE_DOMAINS.MANAGEMENT, category: 'Finance', hours: 10, mode: 'online', status: 'Upcoming', modules: [], features: [] },
          ],
        };
      }
      if (endpoint === '/courses/SOON001') {
        return {
          success: true,
          data: { id: 'SOON001', title: 'Hidden Future Course', domain: 'Technology', category: 'AI', hours: 10, mode: 'online', status: 'Coming Soon' },
        };
      }
      if (endpoint === '/categories') {
        return { success: true, data: ['Manufacturing', 'AI', 'Finance'] };
      }
      throw new Error(`Unexpected endpoint: ${endpoint}`);
    },
  });

  assert.equal(isComingSoonCourse({ status: 'Coming Soon' }), true);
  assert.equal(isComingSoonCourse({ status: 'Completed' }), false);

  const courses = await service.fetchCourses();
  assert.equal(courses.length, 1);
  assert.equal(courses[0].id, 'TECH001');

  await assert.rejects(() => service.fetchCourseById('SOON001'), (err) => err.status === 404);
});

test('filterPublicCourses and sortPublicCourses handle null fields safely without throwing', () => {
  const sample = [
    normalizeBackendCourse({ id: 'LEAD002', title: 'Project Management', shortDescription: null, trainer: null, domain: 'Management', category: 'Unspecified', hours: 30, mode: 'online', status: 'Completed', keywords: [], learn: [], modules: [{ title: 'Initiation', description: '' }], features: [] }),
    normalizeBackendCourse({ id: 'TECH001', title: '3D Printing', shortDescription: null, trainer: null, domain: 'Technology', category: 'Manufacturing', hours: 20, mode: 'online', status: 'Completed', keywords: [], learn: [], modules: [{ title: 'Additive', description: '' }], features: [] }),
  ];

  const byQuery = filterPublicCourses(sample, { query: 'initiation' });
  assert.deepEqual(byQuery.map((c) => c.id), ['LEAD002']);

  const byCat = filterPublicCourses(sample, { domain: 'Technology', category: 'Manufacturing' });
  assert.deepEqual(byCat.map((c) => c.id), ['TECH001']);

  assert.deepEqual(sortPublicCourses(sample, 'id').map((c) => c.id), ['LEAD002', 'TECH001']);
  assert.deepEqual(sortPublicCourses(sample, 'duration-asc').map((c) => c.id), ['TECH001', 'LEAD002']);
  assert.deepEqual(sortPublicCourses(sample, 'duration-desc').map((c) => c.id), ['LEAD002', 'TECH001']);
});

test('fetchCourses propagates backend errors cleanly without falling back to static courses', async () => {
  const service = createCourseService({
    requestImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });

  await assert.rejects(() => service.fetchCourses(), /Failed to fetch/);
});

test('normalizeAdminCourse preserves hidden fields, numeric zero price, raw image null, raw category, and blank module descriptions', () => {
  const adminCourse = normalizeAdminCourse({
    id: 'MGMT001',
    title: 'Executive Finance',
    shortDescription: null,
    domain: 'Management',
    category: ': Corporate Finance',
    hours: 24,
    mode: 'blended',
    price: 0,
    status: 'Upcoming',
    registrationDeadline: '2026-10-01',
    startDate: '2026-10-15',
    endDate: '2026-10-30',
    trainer: 'Prof. Sharma',
    image: null,
    contactPerson: 'Dean SpoRIC',
    contactEmail: 'dean@vit.ac.in',
    contactNumber: '044-12345678',
    keywords: ['Finance', 'Valuation'],
    learn: ['Evaluate capital budgets'],
    modules: [
      { title: 'Capital Structure', description: '' },
      { title: 'Valuation', description: 'DCF & comparables' },
    ],
    features: ['Certificate'],
    sessions: [{ batch: 1, date: '2026-10-15' }],
    syllabusPdf: { url: '/files/mgmt001.pdf', name: 'MGMT001.pdf', size: 2048 },
  });

  assert.equal(adminCourse.price, 0);
  assert.equal(adminCourse.registrationDeadline, '2026-10-01');
  assert.equal(adminCourse.startDate, '2026-10-15');
  assert.equal(adminCourse.endDate, '2026-10-30');
  assert.equal(adminCourse.image, null);
  assert.equal(adminCourse.category, ': Corporate Finance');
  assert.deepEqual(adminCourse.sessions, [{ batch: 1, date: '2026-10-15' }]);
  assert.deepEqual(adminCourse.syllabusPdf, { url: '/files/mgmt001.pdf', name: 'MGMT001.pdf', size: 2048 });
  assert.deepEqual(adminCourse.modules, [
    { title: 'Capital Structure', description: '' },
    { title: 'Valuation', description: 'DCF & comparables' },
  ]);
});

test('buildAdminCreateCoursePayload validates DTO constraints, allows blank module descriptions, and blocks data URLs', () => {
  assert.equal(COURSE_ID_REGEX.test('TECH-105_A'), true);
  assert.equal(COURSE_ID_REGEX.test('-BAD'), false);
  assert.deepEqual(ADMIN_COURSE_STATUSES, [
    'Open for Registration',
    'Upcoming',
    'Registration Closed',
    'Completed',
  ]);

  const payload = buildAdminCreateCoursePayload({
    id: 'tech-105',
    title: 'Edge AI Systems',
    domain: COURSE_DOMAINS.TECHNOLOGY,
    category: 'Embedded AI',
    hours: 30,
    mode: 'offline',
    status: COURSE_STATUS.UPCOMING,
    modules: [
      { title: 'Edge Inference', description: '' },
      { title: '', description: '' },
    ],
    learn: ['Deploy quantized models'],
    features: [],
  });

  assert.equal(payload.id, 'TECH-105');
  assert.equal(payload.price, 0);
  assert.deepEqual(payload.modules, [{ title: 'Edge Inference', description: '' }]);

  assert.throws(
    () =>
      buildAdminCreateCoursePayload({
        id: 'TECH-105',
        title: 'Edge AI',
        domain: COURSE_DOMAINS.TECHNOLOGY,
        category: 'AI',
        hours: 10,
        mode: 'online',
        status: COURSE_STATUS.OPEN,
        image: 'data:image/png;base64,iVBORw0KGgo=',
      }),
    /Base64 inline image uploads/
  );

  assert.throws(
    () =>
      buildAdminCreateCoursePayload({
        id: 'TECH-105',
        title: 'Edge AI',
        domain: COURSE_DOMAINS.TECHNOLOGY,
        category: 'AI',
        hours: 10,
        mode: 'online',
        status: COURSE_STATUS.OPEN,
        modules: [{ title: '', description: 'Description without title' }],
      }),
    /non-blank title/
  );

  assert.throws(
    () =>
      buildAdminCreateCoursePayload({
        id: 'TECH-105',
        title: 'Edge AI',
        domain: COURSE_DOMAINS.TECHNOLOGY,
        category: 'AI',
        hours: 0,
        mode: 'online',
        status: COURSE_STATUS.OPEN,
      }),
    /positive whole number/
  );
});

test('buildAdminUpdateCoursePayload preserves hidden pricing, dates, sessions, media, and detects server drift', () => {
  const original = normalizeAdminCourse({
    id: 'TECH001',
    title: '3D Printing',
    domain: 'Technology',
    category: 'Manufacturing',
    hours: 20,
    mode: 'online',
    price: 0,
    status: 'Completed',
    registrationDeadline: '2024-02-01',
    startDate: '2024-02-10',
    endDate: '2024-02-20',
    image: '/gallery/custom.png',
    sessions: [{ batch: 1, date: '2024-02-10' }],
    syllabusPdf: { url: '/files/tech001.pdf', name: 'TECH001.pdf', size: 1024 },
    modules: [{ title: 'Additive Basics', description: '' }],
  });

  const payload = buildAdminUpdateCoursePayload(
    {
      title: '3D Printing & Rapid Prototyping',
      domain: 'Technology',
      category: 'Manufacturing',
      hours: 24,
      mode: 'blended',
      status: 'Open for Registration',
      modules: [{ title: 'Additive Basics', description: '' }],
    },
    original
  );

  assert.equal('id' in payload, false);
  assert.equal(payload.price, 0);
  assert.equal(payload.registrationDeadline, '2024-02-01');
  assert.equal(payload.startDate, '2024-02-10');
  assert.equal(payload.endDate, '2024-02-20');
  assert.equal(payload.image, '/gallery/custom.png');
  assert.deepEqual(payload.sessions, [{ batch: 1, date: '2024-02-10' }]);
  assert.deepEqual(payload.syllabusPdf, { url: '/files/tech001.pdf', name: 'TECH001.pdf', size: 1024 });
  assert.deepEqual(payload.modules, [{ title: 'Additive Basics', description: '' }]);

  assert.equal(haveAdminCourseServerFieldsChanged(original, { ...original }), false);
  assert.equal(
    haveAdminCourseServerFieldsChanged(original, { ...original, hours: 99 }),
    true
  );
});

test('admin CRUD service methods load Upcoming courses, invalidate caches, notify listeners, and prevent stale cache writes', async () => {
  const coursesDb = [
    {
      id: 'TECH001',
      title: 'Initial Title',
      domain: COURSE_DOMAINS.TECHNOLOGY,
      category: 'Manufacturing',
      hours: 20,
      mode: 'online',
      price: 0,
      status: COURSE_STATUS.COMPLETED,
      modules: [{ title: 'Intro', description: '' }],
      features: ['Certificate'],
      learn: ['Build'],
    },
    {
      id: 'UP999',
      title: 'Upcoming Internal Course',
      domain: COURSE_DOMAINS.MANAGEMENT,
      category: 'Strategy',
      hours: 16,
      mode: 'offline',
      price: 2500,
      status: COURSE_STATUS.UPCOMING,
      modules: [],
      features: [],
      learn: [],
    },
  ];

  const events = [];
  let staleReadResolve;
  let delayFirstPublicRead = false;

  const service = createCourseService({
    requestImpl: async (endpoint, options = {}) => {
      const method = options.method || 'GET';
      if (endpoint === '/courses' && method === 'GET') {
        if (delayFirstPublicRead) {
          delayFirstPublicRead = false;
          await new Promise((resolve) => {
            staleReadResolve = resolve;
          });
        }
        return { success: true, data: structuredClone(coursesDb) };
      }
      if (endpoint.startsWith('/courses/') && method === 'GET') {
        const id = decodeURIComponent(endpoint.slice('/courses/'.length));
        const found = coursesDb.find((c) => c.id === id);
        if (!found) throw new AuthApiError(404, 'COURSE_NOT_FOUND', 'Course not found');
        return { success: true, data: structuredClone(found) };
      }
      if (endpoint === '/courses' && method === 'POST') {
        const body = JSON.parse(options.body);
        if (coursesDb.some((c) => c.id === body.id)) {
          throw new AuthApiError(409, 'COURSE_ID_EXISTS', 'Course ID already exists');
        }
        coursesDb.push(body);
        return { success: true, data: structuredClone(body) };
      }
      if (endpoint.startsWith('/courses/') && method === 'PUT') {
        const id = decodeURIComponent(endpoint.slice('/courses/'.length));
        const idx = coursesDb.findIndex((c) => c.id === id);
        if (idx === -1) throw new AuthApiError(404, 'COURSE_NOT_FOUND', 'Course not found');
        const body = JSON.parse(options.body);
        coursesDb[idx] = { id, ...body };
        return { success: true, data: structuredClone(coursesDb[idx]) };
      }
      if (endpoint.startsWith('/courses/') && method === 'DELETE') {
        const id = decodeURIComponent(endpoint.slice('/courses/'.length));
        const idx = coursesDb.findIndex((c) => c.id === id);
        if (idx === -1) throw new AuthApiError(404, 'COURSE_NOT_FOUND', 'Course not found');
        coursesDb.splice(idx, 1);
        return { success: true, data: { id, deleted: true } };
      }
      throw new Error(`Unexpected request: ${method} ${endpoint}`);
    },
  });

  const unsubscribe = service.subscribeCatalogUpdates((ev) => events.push(ev));

  // Admin sees Upcoming while public does not
  const adminAll = await service.fetchAdminCourses();
  assert.equal(adminAll.length, 2);
  const publicAll = await service.fetchCourses();
  assert.equal(publicAll.length, 1);

  // Create succeeds and rejects duplicate ID 409 cleanly
  const created = await service.createAdminCourse({
    id: 'TECH900',
    title: 'Robotics Workshop',
    domain: COURSE_DOMAINS.TECHNOLOGY,
    category: 'Robotics',
    hours: 12,
    mode: 'online',
    status: COURSE_STATUS.OPEN,
    modules: [{ title: 'Kinematics', description: '' }],
  });
  assert.equal(created.id, 'TECH900');

  await assert.rejects(
    () =>
      service.createAdminCourse({
        id: 'TECH900',
        title: 'Duplicate Workshop',
        domain: COURSE_DOMAINS.TECHNOLOGY,
        category: 'Robotics',
        hours: 12,
        mode: 'online',
        status: COURSE_STATUS.OPEN,
      }),
    (err) => err.status === 409 && err.code === 'COURSE_ID_EXISTS'
  );

  // Stale-epoch guard: start a delayed read, perform PUT update, resolve old read, ensure next fetch sees updated title
  delayFirstPublicRead = true;
  const staleReadPromise = service.fetchCourses({ force: true });
  const original = await service.fetchAdminCourseById('TECH001');
  await service.updateAdminCourse(
    'TECH001',
    {
      title: 'Updated Title',
      domain: COURSE_DOMAINS.TECHNOLOGY,
      category: 'Manufacturing',
      hours: 25,
      mode: 'online',
      status: COURSE_STATUS.OPEN,
      modules: original.modules,
    },
    original
  );
  staleReadResolve();
  await staleReadPromise;

  const refreshedPublic = await service.fetchCourses();
  assert.equal(refreshedPublic.find((c) => c.id === 'TECH001').title, 'Updated Title');

  // Delete succeeds and rejects missing course 404
  const deleted = await service.deleteAdminCourse('UP999');
  assert.deepEqual(deleted, { id: 'UP999', deleted: true });
  await assert.rejects(
    () => service.deleteAdminCourse('UP999'),
    (err) => err.status === 404
  );

  assert.deepEqual(
    events.map((e) => `${e.type}:${e.courseId}`),
    ['created:TECH900', 'updated:TECH001', 'deleted:UP999']
  );

  unsubscribe();
});
