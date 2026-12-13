import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import GlassCard from '../components/GlassCard';
import AdminModal from '../components/AdminModal';
import modalStyles from '../components/AdminModal.module.css';
import CmsSectionHeader from '../components/CmsSectionHeader';
import {
  OverviewIcon,
  BookIcon,
  BuildingIcon,
  MessageIcon,
  ScrollIcon,
  ImageIcon,
  BannerIcon,
  UsersIcon,
  CreditCardIcon,
  UserIcon,
  PlusIcon,
  GearIcon,
  ChartIcon,
  StarIcon,
  PhoneIcon,
  AwardIcon,
  CheckIcon,
  XIcon,
} from '../components/DashboardIcons';
import {
  getAllEnquiries,
  getUserEnquiries,
  getUserInterestedCourseIds,
} from '../data/courses';
import {
  courseService,
  COURSE_DOMAINS,
  COURSE_STATUS,
  ADMIN_COURSE_STATUSES,
  COURSE_MODES,
  isComingSoonCourse,
  haveAdminCourseServerFieldsChanged,
} from '../services/courseService';
import { getAllGalleryItems, GALLERY_CATEGORIES } from '../data/galleryData';
import { getAllBanners } from '../data/bannersData';
import { getAllPreviousPrograms } from '../data/previousPrograms';
import { getAllCorporateTrainings, getAcademicYearFromDate } from '../data/corporateTrainingOrganizedData';
import { getAllTestimonials } from '../data/testimonialsData';
import { getNaacData, getAllRankings } from '../data/rankingsData';
import CourseContentEditor from '../components/CourseContentEditor';
import {
  getDefaultLearnItems,
  getDefaultModuleItems,
  getDefaultFeatureItems,
  sanitizeModuleTitle,
} from '../utils/courseContentHelpers';
import styles from './Dashboard.module.css';

const ADMIN_TABS = new Set([
  'overview',
  'courses',
  'corporate-training',
  'enquiries',
  'programs',
  'gallery',
  'banners',
  'users',
  'testimonials',
  'rankings',
]);
const STUDENT_TABS = new Set(['my-courses', 'courses', 'saved-courses', 'my-queries']);
const BACKEND_MUTATION_UNSUPPORTED_MSG =
  'This administrative write operation is not supported by the current Spring Boot backend yet. No server or local changes were applied.';

export default function Dashboard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const { user, role, isAuthenticated, isInitializing, isUnavailable, retrySessionRestore } = useAuth();
  const isAdmin = Boolean(isAuthenticated && user && role === 'ADMIN');
  const [activeTab, setActiveTab] = useState('my-courses');

  // Admin Data states (courses come from authoritative Spring Boot backend; unsupported CMS/telemetry remain isolated)
  const [analytics] = useState(null);
  const [coursesList, setCoursesList] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState('');
  const [courseSearch, setCourseSearch] = useState('');
  const [courseDomainFilter, setCourseDomainFilter] = useState('All');
  const [courseStatusFilter, setCourseStatusFilter] = useState('All');
  const [galleryList, setGalleryList] = useState([]);
  const [bannersList, setBannersList] = useState([]);
  const [programsList, setProgramsList] = useState([]);
  const [corporateTrainingsList, setCorporateTrainingsList] = useState([]);
  const [enquiriesList, setEnquiriesList] = useState([]);
  const [usersList] = useState([]);
  const [paymentsList] = useState([]);

  // Student Data states
  const [userEnquiries, setUserEnquiries] = useState([]);
  const [savedCourses, setSavedCourses] = useState([]);

  // Notifications / feedback
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');

  // Corporate Training CMS states (ADMIN ONLY)
  const [showCorporateTrainingModal, setShowCorporateTrainingModal] = useState(false);
  const [editingCorporateTraining, setEditingCorporateTraining] = useState(null);
  const [trainingStartDate, setTrainingStartDate] = useState('');
  const [trainingEndDate, setTrainingEndDate] = useState('');
  const [trainingSchool, setTrainingSchool] = useState('SELECT');
  const [trainingTrainers, setTrainingTrainers] = useState(['']);
  const [trainingTitle, setTrainingTitle] = useState('');
  const [trainingCompany, setTrainingCompany] = useState('');
  const [trainingDescription, setTrainingDescription] = useState('');
  const [trainingError, setTrainingError] = useState('');
  const [trainingSaving, setTrainingSaving] = useState(false);
  const [deletingCorporateTraining, setDeletingCorporateTraining] = useState(null);
  const [trainingSearch, setTrainingSearch] = useState('');
  const [trainingYearFilter, setTrainingYearFilter] = useState('All');

  // Course edit / add / delete modal states (authoritative Spring Boot CRUD)
  const [editingCourse, setEditingCourse] = useState(null);
  const [openingEditId, setOpeningEditId] = useState('');
  const [confirmStaleOverwrite, setConfirmStaleOverwrite] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDomain, setEditDomain] = useState(COURSE_DOMAINS.TECHNOLOGY);
  const [editCategory, setEditCategory] = useState('');
  const [editHours, setEditHours] = useState(20);
  const [editMode, setEditMode] = useState('online');
  const [editStatus, setEditStatus] = useState(COURSE_STATUS.OPEN);
  const [editShortDescription, setEditShortDescription] = useState('');
  const [editTrainer, setEditTrainer] = useState('');
  const [editKeywordsText, setEditKeywordsText] = useState('');
  const [editContactPerson, setEditContactPerson] = useState('');
  const [editContactEmail, setEditContactEmail] = useState('');
  const [editContactNumber, setEditContactNumber] = useState('');
  const [editLearn, setEditLearn] = useState(getDefaultLearnItems());
  const [editModules, setEditModules] = useState(getDefaultModuleItems());
  const [editFeatures, setEditFeatures] = useState(getDefaultFeatureItems());
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editCourseError, setEditCourseError] = useState('');

  const [deletingCourse, setDeletingCourse] = useState(null);
  const [deleteCourseSubmitting, setDeleteCourseSubmitting] = useState(false);
  const [deleteCourseError, setDeleteCourseError] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [addCourseError, setAddCourseError] = useState('');
  const [newCourseLearn, setNewCourseLearn] = useState(getDefaultLearnItems());
  const [newCourseModules, setNewCourseModules] = useState(getDefaultModuleItems());
  const [newCourseFeatures, setNewCourseFeatures] = useState(getDefaultFeatureItems());
  const [newCourseSubmitting, setNewCourseSubmitting] = useState(false);
  const [newCourse, setNewCourse] = useState({
    id: '',
    title: '',
    shortDescription: '',
    domain: COURSE_DOMAINS.TECHNOLOGY,
    category: '',
    hours: 20,
    mode: 'online',
    status: COURSE_STATUS.OPEN,
    trainer: '',
    keywordsText: '',
    contactPerson: '',
    contactEmail: '',
    contactNumber: '',
  });

  // Gallery CMS modal states (ADMIN ONLY)
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [photoTitle, setPhotoTitle] = useState('');
  const [photoDesc, setPhotoDesc] = useState('');
  const [photoCategory, setPhotoCategory] = useState('Corporate Training');
  const [photoCompany, setPhotoCompany] = useState('');
  const [photoImagePreview, setPhotoImagePreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);
  const [deletingPhotoItem, setDeletingPhotoItem] = useState(null);

  // Banner CMS modal states (ADMIN ONLY)
  const [showBannerModal, setShowBannerModal] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerAlt, setBannerAlt] = useState('');
  const [bannerDesc, setBannerDesc] = useState('');
  const [bannerImagePreview, setBannerImagePreview] = useState('');
  const [bannerActive, setBannerActive] = useState(true);
  const [bannerOrder, setBannerOrder] = useState(0);
  const [bannerError, setBannerError] = useState('');
  const [bannerSaving, setBannerSaving] = useState(false);
  const [deletingBannerItem, setDeletingBannerItem] = useState(null);

  // Previous Programs modal states (ADMIN ONLY)
  const [showProgramModal, setShowProgramModal] = useState(false);
  const [editingProgram, setEditingProgram] = useState(null);
  const [progTitle, setProgTitle] = useState('');
  const [progCategory, setProgCategory] = useState('Corporate Training');
  const [progClient, setProgClient] = useState('');
  const [progDate, setProgDate] = useState('');
  const [progYear, setProgYear] = useState('2026');
  const [progCount, setProgCount] = useState('');
  const [progDesc, setProgDesc] = useState('');
  const [progOutcomes, setProgOutcomes] = useState('');
  const [progImage, setProgImage] = useState('');
  const [progError, setProgError] = useState('');
  const [deletingProgram, setDeletingProgram] = useState(null);

  // Corporate Testimonials modal states (ADMIN ONLY)
  const [testimonialsList, setTestimonialsList] = useState([]);
  const [showTestimonialModal, setShowTestimonialModal] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState(null);
  const [testimonialQuote, setTestimonialQuote] = useState('');
  const [testimonialName, setTestimonialName] = useState('');
  const [testimonialDesignation, setTestimonialDesignation] = useState('');
  const [testimonialCompany, setTestimonialCompany] = useState('');
  const [testimonialError, setTestimonialError] = useState('');
  const [testimonialSaving, setTestimonialSaving] = useState(false);
  const [deletingTestimonial, setDeletingTestimonial] = useState(null);
  const [testimonialSearch, setTestimonialSearch] = useState('');

  // University Rankings & Accreditations states (ADMIN ONLY)
  const [rankingsListState, setRankingsListState] = useState([]);
  const [naacDataState, setNaacDataState] = useState(null);
  const [showRankingModal, setShowRankingModal] = useState(false);
  const [editingRanking, setEditingRanking] = useState(null);
  const [rankingAgency, setRankingAgency] = useState('');
  const [rankingYear, setRankingYear] = useState(new Date().getFullYear().toString());
  const [rankingValue, setRankingValue] = useState('');
  const [rankingCategory, setRankingCategory] = useState('');
  const [rankingScope, setRankingScope] = useState('National');
  const [rankingDesc, setRankingDesc] = useState('');
  const [rankingError, setRankingError] = useState('');
  const [rankingSaving, setRankingSaving] = useState(false);
  const [deletingRanking, setDeletingRanking] = useState(null);
  const [rankingSearch, setRankingSearch] = useState('');

  // NAAC Accreditation edit modal states
  const [showNaacModal, setShowNaacModal] = useState(false);
  const [naacAgency, setNaacAgency] = useState('');
  const [naacFullName, setNaacFullName] = useState('');
  const [naacGrade, setNaacGrade] = useState('');
  const [naacScore, setNaacScore] = useState('');
  const [naacCycle, setNaacCycle] = useState('');
  const [naacDesc, setNaacDesc] = useState('');
  const [naacError, setNaacError] = useState('');
  const [naacSaving, setNaacSaving] = useState(false);

  // Image compressor helper
  const compressImageFile = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const maxWidth = 1200;
          const maxHeight = 900;
          let { width, height } = img;
          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const notifyUnsupportedMutation = (setModalError = null) => {
    const message = BACKEND_MUTATION_UNSUPPORTED_MSG;
    if (typeof setModalError === 'function') {
      setModalError(message);
    }
    setActionError(message);
    setTimeout(() => setActionError(''), 6000);
  };

  const notifyActionSuccess = (message) => {
    setActionError('');
    setActionSuccess(message);
    setTimeout(() => setActionSuccess(''), 6000);
  };

  const loadBackendCourses = useCallback(
    async ({ force = false } = {}) => {
      setCoursesLoading(true);
      setCoursesError('');
      try {
        const fetched = isAdmin
          ? await courseService.fetchAdminCourses({ force })
          : await courseService.fetchCourses({ force });
        setCoursesList(fetched);
        if (user?.email) {
          const savedIds = getUserInterestedCourseIds(user.email);
          setSavedCourses(fetched.filter((c) => savedIds.includes(c.id)));
        }
        return fetched;
      } catch (err) {
        const msg = err?.message || 'Unable to load courses from the Spring Boot backend.';
        setCoursesError(msg);
        return [];
      } finally {
        setCoursesLoading(false);
      }
    },
    [isAdmin, user]
  );

  const refreshAllData = useCallback(() => {
    loadBackendCourses({ force: false });

    const allG = getAllGalleryItems();
    setGalleryList(allG);

    const allB = getAllBanners();
    setBannersList(allB);

    const allP = getAllPreviousPrograms();
    setProgramsList(allP);

    const allCT = getAllCorporateTrainings();
    setCorporateTrainingsList(allCT);

    const allE = getAllEnquiries();
    setEnquiriesList(allE);

    const allT = getAllTestimonials();
    setTestimonialsList(allT);

    const allR = getAllRankings();
    setRankingsListState(allR);

    const naac = getNaacData();
    setNaacDataState(naac);

    if (user?.email) {
      setUserEnquiries(getUserEnquiries(user.email));
    } else {
      setUserEnquiries([]);
      setSavedCourses([]);
    }
  }, [loadBackendCourses, user]);

  useEffect(() => {
    if (!isInitializing && !isUnavailable && !isAuthenticated) {
      navigate('/login?redirect=/dashboard', { replace: true });
    }
  }, [isAuthenticated, isInitializing, isUnavailable, navigate]);

  useEffect(() => {
    if (isAdmin) {
      setActiveTab(urlTab && ADMIN_TABS.has(urlTab) ? urlTab : 'overview');
    } else {
      setActiveTab(urlTab && STUDENT_TABS.has(urlTab) ? urlTab : 'my-courses');
    }
  }, [isAdmin, urlTab]);

  useEffect(() => {
    if (isAuthenticated && user) {
      refreshAllData();
    }
  }, [isAuthenticated, user, refreshAllData]);

  useEffect(() => {
    const handleTestimonialsUpdate = () => {
      setTestimonialsList(getAllTestimonials());
    };
    const handleRankingsUpdate = () => {
      setRankingsListState(getAllRankings());
      setNaacDataState(getNaacData());
    };
    window.addEventListener('sporic_testimonials_updated', handleTestimonialsUpdate);
    window.addEventListener('sporic_rankings_updated', handleRankingsUpdate);
    window.addEventListener('storage', handleTestimonialsUpdate);
    window.addEventListener('storage', handleRankingsUpdate);
    return () => {
      window.removeEventListener('sporic_testimonials_updated', handleTestimonialsUpdate);
      window.removeEventListener('sporic_rankings_updated', handleRankingsUpdate);
      window.removeEventListener('storage', handleTestimonialsUpdate);
      window.removeEventListener('storage', handleRankingsUpdate);
    };
  }, []);

  // --- COURSE MANAGEMENT HANDLERS (SPRING BOOT BACKEND) ---
  const resetNewCourseModal = () => {
    setNewCourse({
      id: '',
      title: '',
      shortDescription: '',
      domain: COURSE_DOMAINS.TECHNOLOGY,
      category: '',
      hours: 20,
      mode: 'online',
      status: COURSE_STATUS.OPEN,
      trainer: '',
      keywordsText: '',
      contactPerson: '',
      contactEmail: '',
      contactNumber: '',
    });
    setNewCourseLearn(getDefaultLearnItems());
    setNewCourseModules(getDefaultModuleItems());
    setNewCourseFeatures(getDefaultFeatureItems());
    setAddCourseError('');
  };

  const handleOpenAddCourseModal = () => {
    if (!isAdmin) return;
    resetNewCourseModal();
    setShowAddModal(true);
  };

  const populateEditFormFromBackendCourse = (backendCourse) => {
    setEditingCourse(backendCourse);
    setConfirmStaleOverwrite(false);
    setEditCourseError('');
    setEditTitle(backendCourse.title || '');
    setEditDomain(backendCourse.domain || COURSE_DOMAINS.TECHNOLOGY);
    setEditCategory(backendCourse.category || '');
    setEditHours(backendCourse.hours || 1);
    setEditMode((backendCourse.mode || 'online').toLowerCase());
    setEditStatus(backendCourse.status || COURSE_STATUS.OPEN);
    setEditShortDescription(backendCourse.shortDescription || '');
    setEditTrainer(backendCourse.trainer || '');
    setEditKeywordsText(
      Array.isArray(backendCourse.keywords) ? backendCourse.keywords.join(', ') : ''
    );
    setEditContactPerson(backendCourse.contactPerson || '');
    setEditContactEmail(backendCourse.contactEmail || '');
    setEditContactNumber(backendCourse.contactNumber || '');

    const popLearn = Array.isArray(backendCourse.learn) && backendCourse.learn.length > 0
      ? backendCourse.learn.map((str, idx) => ({ id: `edit_learn_${idx}_${Date.now()}`, value: str }))
      : getDefaultLearnItems();
    setEditLearn(popLearn);

    const popModules = Array.isArray(backendCourse.modules) && backendCourse.modules.length > 0
      ? backendCourse.modules.map((m, idx) => ({
          id: `edit_mod_${idx}_${Date.now()}`,
          title: typeof m === 'object' && m !== null ? String(m.title || '') : sanitizeModuleTitle(String(m || '')),
          description: typeof m === 'object' && m !== null ? String(m.description || '') : '',
        }))
      : getDefaultModuleItems();
    setEditModules(popModules);

    const popFeatures = Array.isArray(backendCourse.features) && backendCourse.features.length > 0
      ? backendCourse.features.map((str, idx) => ({ id: `edit_feat_${idx}_${Date.now()}`, value: str }))
      : getDefaultFeatureItems();
    setEditFeatures(popFeatures);
  };

  const startEditingCourse = async (courseSummary) => {
    if (!isAdmin || !courseSummary?.id || openingEditId) return;
    setOpeningEditId(courseSummary.id);
    setActionError('');
    try {
      const authoritativeCourse = await courseService.fetchAdminCourseById(courseSummary.id, {
        force: true,
      });
      populateEditFormFromBackendCourse(authoritativeCourse);
    } catch (err) {
      setActionError(err?.message || `Unable to load course "${courseSummary.id}" for editing.`);
    } finally {
      setOpeningEditId('');
    }
  };

  const handleUpdateCourse = async (e) => {
    e.preventDefault();
    if (!isAdmin || !editingCourse || editSubmitting) return;

    setEditCourseError('');
    setEditSubmitting(true);
    try {
      // Best-effort pre-submit concurrent change check (backend currently lacks version/ETag)
      if (!confirmStaleOverwrite) {
        let latestServerCourse = null;
        try {
          latestServerCourse = await courseService.fetchAdminCourseById(editingCourse.id, {
            force: true,
          });
        } catch (fetchErr) {
          if (fetchErr?.status === 404 || fetchErr?.code === 'COURSE_NOT_FOUND') {
            setEditCourseError(
              'This course no longer exists on the server. Close this modal and refresh the list.'
            );
            await loadBackendCourses({ force: true });
            return;
          }
          // Non-404 pre-check errors stop cleanly rather than overwriting blind
          setEditCourseError(
            fetchErr?.message || 'Unable to verify latest server record before saving.'
          );
          return;
        }

        if (haveAdminCourseServerFieldsChanged(editingCourse, latestServerCourse)) {
          setConfirmStaleOverwrite(true);
          setEditCourseError(
            'Warning: This course was modified on the server since you opened Edit. Click "Overwrite & Save Changes" to confirm saving your edits, or Cancel to reload.'
          );
          return;
        }
      }

      const keywords = String(editKeywordsText || '')
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);

      const updatedCourse = await courseService.updateAdminCourse(
        editingCourse.id,
        {
          title: editTitle,
          domain: editDomain,
          category: editCategory,
          hours: Number(editHours),
          mode: editMode,
          status: editStatus,
          shortDescription: editShortDescription,
          trainer: editTrainer,
          keywords,
          contactPerson: editContactPerson,
          contactEmail: editContactEmail,
          contactNumber: editContactNumber,
          learn: editLearn.map((item) => item.value),
          modules: editModules.map((mod) => ({
            title: mod.title,
            description: mod.description ?? '',
          })),
          features: editFeatures.map((item) => item.value),
        },
        editingCourse
      );

      setEditingCourse(null);
      setConfirmStaleOverwrite(false);
      await loadBackendCourses({ force: true });
      notifyActionSuccess(`Course "${updatedCourse.title}" (${updatedCourse.id}) updated successfully.`);
    } catch (err) {
      setEditCourseError(err?.message || 'Unable to save course updates.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleCreateNewCourse = async (e) => {
    e.preventDefault();
    if (!isAdmin || newCourseSubmitting) return;

    setAddCourseError('');
    setNewCourseSubmitting(true);
    try {
      const keywords = String(newCourse.keywordsText || '')
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);

      const createdCourse = await courseService.createAdminCourse({
        id: newCourse.id,
        title: newCourse.title,
        domain: newCourse.domain,
        category: newCourse.category,
        hours: Number(newCourse.hours),
        mode: newCourse.mode,
        status: newCourse.status,
        shortDescription: newCourse.shortDescription,
        trainer: newCourse.trainer,
        keywords,
        contactPerson: newCourse.contactPerson,
        contactEmail: newCourse.contactEmail,
        contactNumber: newCourse.contactNumber,
        learn: newCourseLearn.map((item) => item.value),
        modules: newCourseModules.map((mod) => ({
          title: mod.title,
          description: mod.description ?? '',
        })),
        features: newCourseFeatures.map((item) => item.value),
      });

      setShowAddModal(false);
      resetNewCourseModal();
      await loadBackendCourses({ force: true });
      notifyActionSuccess(`Course "${createdCourse.title}" (${createdCourse.id}) created successfully.`);
    } catch (err) {
      setAddCourseError(err?.message || 'Unable to create course.');
    } finally {
      setNewCourseSubmitting(false);
    }
  };

  const openDeleteCourseModal = (courseItem) => {
    if (!isAdmin || !courseItem?.id) return;
    setDeleteCourseError('');
    setDeletingCourse(courseItem);
  };

  const handleConfirmDeleteCourse = async () => {
    if (!isAdmin || !deletingCourse?.id || deleteCourseSubmitting) return;

    setDeleteCourseError('');
    setDeleteCourseSubmitting(true);
    try {
      const targetTitle = deletingCourse.title;
      const targetId = deletingCourse.id;
      await courseService.deleteAdminCourse(targetId);
      setDeletingCourse(null);
      await loadBackendCourses({ force: true });
      notifyActionSuccess(`Course "${targetTitle}" (${targetId}) deleted from catalog.`);
    } catch (err) {
      setDeleteCourseError(err?.message || 'Unable to delete course.');
    } finally {
      setDeleteCourseSubmitting(false);
    }
  };

  // --- GALLERY CMS HANDLERS ---
  const handleOpenAddPhoto = () => {
    setEditingPhoto(null);
    setPhotoTitle('');
    setPhotoDesc('');
    setPhotoCategory('Corporate Training');
    setPhotoCompany('');
    setPhotoImagePreview('');
    setPhotoError('');
    setShowPhotoModal(true);
  };

  const handleOpenEditPhoto = (photo) => {
    setEditingPhoto(photo);
    setPhotoTitle(photo.title || '');
    setPhotoDesc(photo.description || '');
    setPhotoCategory(photo.category || 'Corporate Training');
    setPhotoCompany(photo.companyName || photo.company || '');
    setPhotoImagePreview(photo.src || photo.imageUrl || '');
    setPhotoError('');
    setShowPhotoModal(true);
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setPhotoError('Unsupported file format. Please upload JPG, PNG, or WEBP images.');
      return;
    }

    setPhotoError('');
    try {
      const compressed = await compressImageFile(file);
      setPhotoImagePreview(compressed);
    } catch {
      setPhotoError('Failed to process image. Try another file.');
    }
  };

  const handleSavePhotoSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!photoImagePreview) return setPhotoError('Please upload an image.');
    if (!photoDesc.trim()) return setPhotoError('Please enter a description.');

    setPhotoSaving(false);
    notifyUnsupportedMutation(setPhotoError);
  };

  const handleConfirmDeletePhoto = async () => {
    if (!isAdmin || !deletingPhotoItem) return;
    setDeletingPhotoItem(null);
    notifyUnsupportedMutation();
  };

  // --- BANNER CMS HANDLERS (ADMIN ONLY) ---
  const handleOpenAddBanner = () => {
    const all = getAllBanners();
    const nextOrder = all.length > 0 ? Math.max(...all.map((b) => b.order || 0)) + 1 : 1;
    setEditingBanner(null);
    setBannerTitle('');
    setBannerAlt('');
    setBannerDesc('');
    setBannerImagePreview('');
    setBannerActive(true);
    setBannerOrder(nextOrder);
    setBannerError('');
    setShowBannerModal(true);
  };

  const handleOpenEditBanner = (banner) => {
    setEditingBanner(banner);
    setBannerTitle(banner.title || '');
    setBannerAlt(banner.alt || '');
    setBannerDesc(banner.description || '');
    setBannerImagePreview(banner.src || banner.imageUrl || '');
    setBannerActive(banner.isActive !== false);
    setBannerOrder(banner.order ?? 1);
    setBannerError('');
    setShowBannerModal(true);
  };

  const handleBannerFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setBannerError('Unsupported file format. Please upload JPG, PNG, or WEBP images.');
      return;
    }

    setBannerError('');
    try {
      const compressed = await compressImageFile(file);
      setBannerImagePreview(compressed);
    } catch {
      setBannerError('Failed to process image. Try another file.');
    }
  };

  const handleSaveBannerSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!bannerImagePreview) return setBannerError('Please upload a banner image.');
    if (!bannerTitle.trim()) return setBannerError('Please enter a banner title.');

    setBannerSaving(false);
    notifyUnsupportedMutation(setBannerError);
  };

  const handleConfirmDeleteBanner = () => {
    if (!isAdmin || !deletingBannerItem) return;
    setDeletingBannerItem(null);
    notifyUnsupportedMutation();
  };

  const handleToggleBannerActive = () => {
    if (!isAdmin) return;
    notifyUnsupportedMutation();
  };

  const handleMoveBanner = () => {
    if (!isAdmin) return;
    notifyUnsupportedMutation();
  };

  // --- PREVIOUS PROGRAMS CMS HANDLERS (ADMIN ONLY) ---
  const handleOpenAddProgram = () => {
    setEditingProgram(null);
    setProgTitle('');
    setProgCategory('Corporate Training');
    setProgClient('');
    setProgDate('October 2026');
    setProgYear('2026');
    setProgCount('45 Corporate Delegates');
    setProgDesc('');
    setProgOutcomes('Empowered executive cohort with strategic operational toolkits\nImplementation of continuous process optimization roadmaps');
    setProgImage('/gallery/lucas_tvs_management_program.jpg');
    setProgError('');
    setShowProgramModal(true);
  };

  const handleOpenEditProgram = (prog) => {
    setEditingProgram(prog);
    setProgTitle(prog.title || '');
    setProgCategory(prog.category || 'Corporate Training');
    setProgClient(prog.clientOrCohort || '');
    setProgDate(prog.date || '');
    setProgYear(prog.year || '2026');
    setProgCount(prog.participantsCount || '');
    setProgDesc(prog.description || '');
    setProgOutcomes((prog.outcomes || []).join('\n'));
    setProgImage(prog.image || '');
    setProgError('');
    setShowProgramModal(true);
  };

  const handleProgramImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setProgImage(compressed);
    } catch {
      setProgError('Failed to process image file.');
    }
  };

  const handleSaveProgramSubmit = (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!progTitle.trim() || !progDesc.trim()) {
      setProgError('Please enter a Program Title and Description.');
      return;
    }

    notifyUnsupportedMutation(setProgError);
  };

  const handleConfirmDeleteProgram = () => {
    if (!isAdmin || !deletingProgram) return;
    setDeletingProgram(null);
    notifyUnsupportedMutation();
  };

  // --- CORPORATE TRAINING HANDLERS (ADMIN ONLY) ---
  const handleOpenAddCorporateTraining = () => {
    setEditingCorporateTraining(null);
    setTrainingStartDate(new Date().toISOString().split('T')[0]);
    setTrainingEndDate('');
    setTrainingSchool('SELECT');
    setTrainingTrainers(['']);
    setTrainingTitle('');
    setTrainingCompany('');
    setTrainingDescription('');
    setTrainingError('');
    setShowCorporateTrainingModal(true);
  };

  const handleOpenEditCorporateTraining = (item) => {
    setEditingCorporateTraining(item);
    setTrainingStartDate(item.startDate || '');
    setTrainingEndDate(item.endDate || '');
    setTrainingSchool(item.school || 'SELECT');
    
    // Parse trainers into array of strings
    const trainersArr = item.trainers
      ? (Array.isArray(item.trainers) ? item.trainers : item.trainers.split(/;|\n/).map((t) => t.trim()).filter(Boolean))
      : [''];
    setTrainingTrainers(trainersArr.length > 0 ? trainersArr : ['']);
    setTrainingTitle(item.title || '');
    setTrainingCompany(item.company || '');
    setTrainingDescription(item.description || '');
    setTrainingError('');
    setShowCorporateTrainingModal(true);
  };

  const handleTrainerChange = (index, value) => {
    setTrainingTrainers((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleAddTrainerField = () => {
    setTrainingTrainers((prev) => [...prev, '']);
  };

  const handleRemoveTrainerField = (index) => {
    setTrainingTrainers((prev) => {
      if (prev.length <= 1) return [''];
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSaveCorporateTrainingSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!trainingStartDate || !trainingSchool || !trainingTitle.trim() || !trainingCompany.trim()) {
      setTrainingError('Please fill Start Date, School, Title, and Company Name.');
      return;
    }

    const cleanTrainers = trainingTrainers.map((t) => t.trim()).filter(Boolean);
    if (cleanTrainers.length === 0) {
      setTrainingError('Please enter at least one trainer name.');
      return;
    }

    setTrainingSaving(false);
    notifyUnsupportedMutation(setTrainingError);
  };

  const handleConfirmDeleteCorporateTraining = async () => {
    if (!isAdmin || !deletingCorporateTraining) return;
    setDeletingCorporateTraining(null);
    notifyUnsupportedMutation();
  };

  // --- TESTIMONIALS HANDLERS (ADMIN ONLY) ---
  const handleOpenAddTestimonial = () => {
    setEditingTestimonial(null);
    setTestimonialQuote('');
    setTestimonialName('');
    setTestimonialDesignation('');
    setTestimonialCompany('');
    setTestimonialError('');
    setShowTestimonialModal(true);
  };

  const handleOpenEditTestimonial = (item) => {
    setEditingTestimonial(item);
    setTestimonialQuote(item.quote || '');
    setTestimonialName(item.name || '');
    setTestimonialDesignation(item.designation || '');
    setTestimonialCompany(item.company || '');
    setTestimonialError('');
    setShowTestimonialModal(true);
  };

  const handleSaveTestimonialSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!testimonialQuote.trim() || !testimonialName.trim() || !testimonialCompany.trim()) {
      setTestimonialError('Please enter quote, executive name, and company.');
      return;
    }

    setTestimonialSaving(false);
    notifyUnsupportedMutation(setTestimonialError);
  };

  const handleConfirmDeleteTestimonial = async () => {
    if (!isAdmin || !deletingTestimonial) return;
    setDeletingTestimonial(null);
    notifyUnsupportedMutation();
  };

  // --- RANKINGS & NAAC HANDLERS (ADMIN ONLY) ---
  const handleOpenAddRanking = () => {
    setEditingRanking(null);
    setRankingAgency('');
    setRankingYear(new Date().getFullYear().toString());
    setRankingValue('');
    setRankingCategory('');
    setRankingScope('National');
    setRankingDesc('');
    setRankingError('');
    setShowRankingModal(true);
  };

  const handleOpenEditRanking = (item) => {
    setEditingRanking(item);
    setRankingAgency(item.agency || '');
    setRankingYear(String(item.year || ''));
    setRankingValue(item.rank || '');
    setRankingCategory(item.category || '');
    setRankingScope(item.scope || 'National');
    setRankingDesc(item.description || '');
    setRankingError('');
    setShowRankingModal(true);
  };

  const handleSaveRankingSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!rankingAgency.trim() || !rankingValue.trim() || !rankingCategory.trim()) {
      setRankingError('Please fill Agency, Rank / Position, and Category.');
      return;
    }

    setRankingSaving(false);
    notifyUnsupportedMutation(setRankingError);
  };

  const handleConfirmDeleteRanking = async () => {
    if (!isAdmin || !deletingRanking) return;
    setDeletingRanking(null);
    notifyUnsupportedMutation();
  };

  const handleOpenEditNaac = () => {
    const current = naacDataState || getNaacData();
    setNaacAgency(current.agency || 'NAAC');
    setNaacFullName(current.fullName || 'National Assessment and Accreditation Council');
    setNaacGrade(current.grade || 'A++');
    setNaacScore(current.score || '3.66 CGPA out of 4');
    setNaacCycle(current.cycle || '4th Cycle in 2021');
    setNaacDesc(current.description || '');
    setNaacError('');
    setShowNaacModal(true);
  };

  const handleSaveNaacSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!naacGrade.trim() || !naacScore.trim()) {
      setNaacError('Please enter NAAC Grade and CGPA score.');
      return;
    }

    setNaacSaving(false);
    notifyUnsupportedMutation(setNaacError);
  };

  // --- ENQUIRIES HANDLER ---
  const handleUpdateQueryStatus = () => {
    if (!isAdmin) return;
    notifyUnsupportedMutation();
  };

  if (isInitializing) {
    return (
      <div className={styles.dashboardContainer} style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>
            <GearIcon size={40} />
          </div>
          <h2>Loading SpoRIC Portal Dashboard...</h2>
        </div>
      </div>
    );
  }

  if (isUnavailable && !user) {
    return (
      <div className={styles.dashboardContainer} style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center', maxWidth: '480px', padding: '2rem' }}>
          <h2>Authentication Service Unavailable</h2>
          <p style={{ color: '#64748B', marginBottom: '1.25rem' }}>
            Unable to verify your session with the backend server. Please check your connection and try again.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => retrySessionRestore()}>
            Retry Session Check
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  // Domain breakdown & filters derived strictly from live backend courses
  const techCoursesCount = coursesList.filter((c) => c.domain === COURSE_DOMAINS.TECHNOLOGY).length;
  const mgmtCoursesCount = coursesList.filter((c) => c.domain === COURSE_DOMAINS.MANAGEMENT).length;
  const leadCoursesCount = coursesList.filter((c) => c.domain === COURSE_DOMAINS.LEADERSHIP).length;
  const totalCoursesCount = coursesList.length || 1;
  const adminCourseCategories = Array.from(
    new Set(coursesList.map((c) => c.category).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));
  const filteredAdminCourses = coursesList.filter((c) => {
    if (courseDomainFilter !== 'All' && c.domain !== courseDomainFilter) return false;
    if (courseStatusFilter !== 'All' && c.status !== courseStatusFilter) return false;
    const q = courseSearch.trim().toLowerCase();
    if (!q) return true;
    return [c.id, c.title, c.category, c.domain, c.trainer]
      .filter(Boolean)
      .some((val) => String(val).toLowerCase().includes(q));
  });

  return (
    <div className={styles.dashboardContainer}>
      {/* Top Banner */}
      <section className={styles.banner}>
        <div className="grid-bg" style={{ opacity: 0.5 }} />
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
                <span className="section-label" style={{ margin: 0 }}>
                  {isAdmin ? 'ADMIN CONTROL CENTRE' : 'CORPORATE TRAINING PORTAL'}
                </span>
                
              </div>
              <h1 className={styles.title}>
                {isAdmin ? 'VIT-TEC Administration Dashboard' : `Welcome, ${user?.fullName || user?.name || 'Learner'}`}
              </h1>
              <p className={styles.subtitle}>
                {isAdmin
                  ? 'Manage courses, enquiries, corporate training, previous programs, gallery and platform activity.'
                  : 'Access your enrolled training programs, saved courses, query statuses, and professional credentials.'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {isAdmin ? (
                <>
                  <button className="btn btn-primary" style={{ fontSize: '0.85rem' }} onClick={handleOpenAddCourseModal}>
                    <PlusIcon size={15} />
                    Add Course
                  </button>
                  <button className="btn btn-secondary" style={{ fontSize: '0.85rem' }} onClick={() => {
                    setEditingCorporateTraining(null);
                    setTrainingStartDate('');
                    setTrainingEndDate('');
                    setTrainingSchool('SELECT');
                    setTrainingTrainers(['']);
                    setTrainingTitle('');
                    setTrainingCompany('');
                    setTrainingDescription('');
                    setTrainingError('');
                    setShowCorporateTrainingModal(true);
                  }}>
                    <BuildingIcon size={15} />
                    Add Training
                  </button>
                  <Link
                    to="/profile"
                    className="btn btn-secondary"
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      color: '#071B4A',
                      padding: '0.55rem 1.15rem',
                      gap: '0.55rem',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    <UserIcon size={16} />
                    Profile
                  </Link>
                  
                </>
              ) : (
                <>
                  <Link
                    to="/profile"
                    className={styles.editProfileBtn}
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      color: '#FFFFFF',
                      padding: '0.55rem 1.1rem',
                      borderRadius: '8px',
                      background: 'rgba(255, 255, 255, 0.12)',
                      border: '1px solid rgba(255, 255, 255, 0.28)',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <UserIcon size={15} color="#FFFFFF" />
                    Edit Profile
                  </Link>
                  <Link to="/courses" className="btn btn-primary" style={{ fontSize: '0.85rem' }}>
                    Browse Courses →
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Dashboard Content */}
      <section className="section" style={{ paddingTop: '2rem' }}>
        <div className="container">
          {actionSuccess && (
            <div style={{ background: '#ECFDF5', border: '1px solid #6EE7B7', color: '#065F46', padding: '0.85rem 1.25rem', borderRadius: '10px', marginBottom: '1.5rem', fontWeight: 600 }}>
              {actionSuccess}
            </div>
          )}
          {actionError && (
            <div style={{ background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '0.85rem 1.25rem', borderRadius: '10px', marginBottom: '1.5rem', fontWeight: 600 }}>
              {actionError}
            </div>
          )}

          {/* ====================================================
              ADMIN VIEW (ADMIN ONLY)
             ==================================================== */}
          {isAdmin && (
            <>
              {/* Admin Navigation Tabs */}
              <div className={styles.tabsWrapper}>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'overview' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('overview')}
                >
                  <OverviewIcon size={16} />
                  Overview
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'courses' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('courses')}
                >
                  <BookIcon size={16} />
                  Courses ({coursesList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'corporate-training' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('corporate-training')}
                >
                  <BuildingIcon size={16} />
                  Corporate Training ({corporateTrainingsList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'enquiries' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('enquiries')}
                >
                  <MessageIcon size={16} />
                  Enquiries ({enquiriesList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'programs' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('programs')}
                >
                  <ScrollIcon size={16} />
                  Previous Programs ({programsList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'gallery' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('gallery')}
                >
                  <ImageIcon size={16} />
                  Gallery CMS ({galleryList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'banners' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('banners')}
                >
                  <BannerIcon size={16} />
                  Banners ({bannersList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'users' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('users')}
                >
                  <UsersIcon size={16} />
                  Users ({usersList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'testimonials' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('testimonials')}
                >
                  <StarIcon size={16} />
                  Corporate Testimonials ({testimonialsList.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'rankings' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('rankings')}
                >
                  <AwardIcon size={16} />
                  University Rankings ({rankingsListState.length})
                </button>
              </div>

              {/* TAB 0: Overview Command Center */}
              {activeTab === 'overview' && (
                <div className={styles.adminOverviewWrapper}>
                  {/* Summary Statistics - 5 Card Compact Responsive Grid */}
                  <div className={styles.overviewStatsGrid}>
                    <div className={styles.statBox}>
                      <div className={styles.statBoxTop}>
                        <div className={styles.statIconBadge} style={{ background: '#EFF6FF', color: '#0284C7', borderColor: '#BAE6FD' }}>
                          <CreditCardIcon size={20} />
                        </div>
                        <span className={styles.statStatusBadge} style={{ background: '#F1F5F9', color: '#475569' }}>
                          Pending Integration
                        </span>
                      </div>
                      <div className={styles.statBoxLabel}>TOTAL PLATFORM REVENUE</div>
                      <div className={styles.statBoxValue}>
                        {analytics?.totalRevenue !== undefined ? `₹${Number(analytics.totalRevenue).toLocaleString()}` : '—'}
                      </div>
                      <div className={styles.statBoxSub}>Backend analytics &amp; payment sync pending</div>
                    </div>

                    <div className={styles.statBox}>
                      <div className={styles.statBoxTop}>
                        <div className={styles.statIconBadge} style={{ background: '#EFF6FF', color: '#2563EB', borderColor: '#BFDBFE' }}>
                          <BookIcon size={20} />
                        </div>
                        <span className={styles.statStatusBadge} style={{ background: '#EFF6FF', color: '#1D4ED8' }}>
                          3 Domains
                        </span>
                      </div>
                      <div className={styles.statBoxLabel}>TOTAL COURSES</div>
                      <div className={styles.statBoxValue}>{coursesList.length}</div>
                      <div className={styles.statBoxSub}>Live Backend Catalog</div>
                    </div>

                    <div className={styles.statBox}>
                      <div className={styles.statBoxTop}>
                        <div className={styles.statIconBadge} style={{ background: '#FFFBEB', color: '#D97706', borderColor: '#FDE68A' }}>
                          <MessageIcon size={20} />
                        </div>
                        <span className={styles.statStatusBadge} style={{ background: '#FFFBEB', color: '#B45309' }}>
                          {enquiriesList.filter(e => e.status === 'NEW').length} New
                        </span>
                      </div>
                      <div className={styles.statBoxLabel}>COURSE ENQUIRIES</div>
                      <div className={styles.statBoxValue}>{enquiriesList.length}</div>
                      <div className={styles.statBoxSub}>Corporate &amp; Student Inquiries</div>
                    </div>

                    <div className={styles.statBox}>
                      <div className={styles.statBoxTop}>
                        <div className={styles.statIconBadge} style={{ background: '#F5F3FF', color: '#7C3AED', borderColor: '#DDD6FE' }}>
                          <ScrollIcon size={20} />
                        </div>
                        <span className={styles.statStatusBadge} style={{ background: '#F5F3FF', color: '#6D28D9' }}>
                          Audited
                        </span>
                      </div>
                      <div className={styles.statBoxLabel}>PREVIOUS PROGRAMS</div>
                      <div className={styles.statBoxValue}>{programsList.length}</div>
                      <div className={styles.statBoxSub}>Published on /about</div>
                    </div>

                    <div className={styles.statBox}>
                      <div className={styles.statBoxTop}>
                        <div className={styles.statIconBadge} style={{ background: '#F0F9FF', color: '#0284C7', borderColor: '#BAE6FD' }}>
                          <BuildingIcon size={20} />
                        </div>
                        <span className={styles.statStatusBadge} style={{ background: '#F0F9FF', color: '#0369A1' }}>
                          4 Academic Years
                        </span>
                      </div>
                      <div className={styles.statBoxLabel}>CORPORATE TRAININGS</div>
                      <div className={styles.statBoxValue}>{corporateTrainingsList.length}</div>
                      <div className={styles.statBoxSub}>Published on /corporate-training</div>
                    </div>
                  </div>

                  {/* Section 2: Quick Actions Grid */}
                  <div className={styles.overviewSection}>
                    <div className={styles.sectionHeaderRow}>
                      <div>
                        <h3 className={styles.sectionHeading}>ADMIN QUICK ACTIONS</h3>
                        <p className={styles.sectionSubheading}>Direct management shortcuts across platform repositories</p>
                      </div>
                    </div>

                    <div className={styles.quickActionsGrid}>
                      <div className={styles.actionCard} onClick={() => setActiveTab('courses')}>
                        <div className={styles.actionCardIcon}><BookIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>Manage Courses</h4>
                          <p className={styles.actionCardDesc}>Create, edit curriculum, and manage live backend courses.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>

                      <div className={styles.actionCard} onClick={() => setActiveTab('corporate-training')}>
                        <div className={styles.actionCardIcon}><BuildingIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>Corporate Trainings</h4>
                          <p className={styles.actionCardDesc}>Manage 31+ corporate training records, trainer rosters, and academic years.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>

                      <div className={styles.actionCard} onClick={() => setActiveTab('enquiries')}>
                        <div className={styles.actionCardIcon}><MessageIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>Course Enquiries</h4>
                          <p className={styles.actionCardDesc}>Review and respond to executive delegate enquiries and cohort questions.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>

                      <div className={styles.actionCard} onClick={() => setActiveTab('programs')}>
                        <div className={styles.actionCardIcon}><ScrollIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>Previous Programs</h4>
                          <p className={styles.actionCardDesc}>Manage historical executive training cohorts, participants, and outcomes.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>

                      <div className={styles.actionCard} onClick={() => setActiveTab('gallery')}>
                        <div className={styles.actionCardIcon}><ImageIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>Gallery CMS</h4>
                          <p className={styles.actionCardDesc}>Upload, categorize, and organize campus and industrial training photos.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>

                      <div className={styles.actionCard} onClick={() => setActiveTab('users')}>
                        <div className={styles.actionCardIcon}><UsersIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>User Governance</h4>
                          <p className={styles.actionCardDesc}>Inspect registered student and corporate profiles, designations, and roles.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>

                      <div className={styles.actionCard} onClick={() => setActiveTab('testimonials')}>
                        <div className={styles.actionCardIcon}><StarIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>Corporate Testimonials</h4>
                          <p className={styles.actionCardDesc}>Manage executive testimonials and corporate feedback on /corporate-testimonials.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>

                      <div className={styles.actionCard} onClick={() => setActiveTab('rankings')}>
                        <div className={styles.actionCardIcon}><AwardIcon size={22} /></div>
                        <div className={styles.actionCardBody}>
                          <h4 className={styles.actionCardTitle}>University Rankings</h4>
                          <p className={styles.actionCardDesc}>Curate institutional rankings (NIRF, QS, THE) and NAAC accreditation on /about.</p>
                        </div>
                        <span className={styles.actionArrow}>→</span>
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Course Distribution & Platform Governance */}
                  <div className={styles.analyticsTwoCol}>
                    {/* Course Distribution */}
                    <div className={styles.analyticsCard}>
                      <div className={styles.cardHeaderSmall}>
                        <h4 className={styles.cardHeaderTitle}>COURSE DISTRIBUTION BY DOMAIN</h4>
                        <span className={styles.badgeTotal}>{coursesList.length} Total</span>
                      </div>
                      <div className={styles.distributionList}>
                        <div className={styles.distItem}>
                          <div className={styles.distMeta}>
                            <span className={styles.distName}><GearIcon size={16} /> Technology</span>
                            <span className={styles.distCount}>{techCoursesCount} Courses ({Math.round((techCoursesCount / totalCoursesCount) * 100)}%)</span>
                          </div>
                          <div className={styles.progressBarBg}>
                            <div className={styles.progressBarFill} style={{ width: `${(techCoursesCount / totalCoursesCount) * 100}%`, background: '#2563EB' }} />
                          </div>
                        </div>

                        <div className={styles.distItem}>
                          <div className={styles.distMeta}>
                            <span className={styles.distName}><ChartIcon size={16} /> Management</span>
                            <span className={styles.distCount}>{mgmtCoursesCount} Courses ({Math.round((mgmtCoursesCount / totalCoursesCount) * 100)}%)</span>
                          </div>
                          <div className={styles.progressBarBg}>
                            <div className={styles.progressBarFill} style={{ width: `${(mgmtCoursesCount / totalCoursesCount) * 100}%`, background: '#059669' }} />
                          </div>
                        </div>

                        <div className={styles.distItem}>
                          <div className={styles.distMeta}>
                            <span className={styles.distName}><StarIcon size={16} /> Leadership &amp; Personality</span>
                            <span className={styles.distCount}>{leadCoursesCount} Courses ({Math.round((leadCoursesCount / totalCoursesCount) * 100)}%)</span>
                          </div>
                          <div className={styles.progressBarBg}>
                            <div className={styles.progressBarFill} style={{ width: `${(leadCoursesCount / totalCoursesCount) * 100}%`, background: '#7C3AED' }} />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Platform System Health */}
                    <div className={styles.analyticsCard}>
                      <div className={styles.cardHeaderSmall}>
                        <h4 className={styles.cardHeaderTitle}>SYSTEM INFRASTRUCTURE &amp; SYNC</h4>
                        <span className={styles.badgeLive}>● Auth Online</span>
                      </div>
                      <div className={styles.sysHealthGrid}>
                        <div className={styles.sysHealthItem}>
                          <span className={styles.sysHealthLabel}>Authentication Service</span>
                          <span className={styles.sysHealthVal} style={{ color: '#059669' }}>Spring Boot JWT Active</span>
                        </div>
                        <div className={styles.sysHealthItem}>
                          <span className={styles.sysHealthLabel}>CMS &amp; Analytics APIs</span>
                          <span className={styles.sysHealthVal} style={{ color: '#64748B' }}>Pending Backend Endpoints</span>
                        </div>
                        <div className={styles.sysHealthItem}>
                          <span className={styles.sysHealthLabel}>Payment Gateway</span>
                          <span className={styles.sysHealthVal} style={{ color: '#64748B' }}>Not Connected Yet</span>
                        </div>
                        <div className={styles.sysHealthItem}>
                          <span className={styles.sysHealthLabel}>Security Clearance</span>
                          <span className={styles.sysHealthVal} style={{ color: '#2563EB' }}>Backend Verified ADMIN</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 1: Courses Management */}
              {activeTab === 'courses' && (
                <GlassCard padding="lg">
                  <CmsSectionHeader
                    title="Course Catalog Management"
                    description={
                      <>
                        Live courses managed here synchronize with <strong>/courses</strong>, <strong>/technology</strong>, <strong>/management</strong>, and <strong>/personality</strong>.
                      </>
                    }
                    viewLink="/courses"
                    viewLabel="View Courses"
                    onAdd={handleOpenAddCourseModal}
                    addLabel="Add Course"
                  />

                  <div style={{ display: 'flex', gap: '0.85rem', marginBottom: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder="Filter by course code, title, category, or trainer..."
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      style={{ flex: '1 1 250px', padding: '0.55rem 0.85rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                    />
                    <select
                      value={courseDomainFilter}
                      onChange={(e) => setCourseDomainFilter(e.target.value)}
                      style={{ padding: '0.55rem 0.85rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem', fontWeight: 600, color: '#0B2A6F' }}
                    >
                      <option value="All">All Domains ({coursesList.length})</option>
                      <option value={COURSE_DOMAINS.TECHNOLOGY}>Technology ({techCoursesCount})</option>
                      <option value={COURSE_DOMAINS.MANAGEMENT}>Management ({mgmtCoursesCount})</option>
                      <option value={COURSE_DOMAINS.LEADERSHIP}>Leadership &amp; Personality ({leadCoursesCount})</option>
                    </select>
                    <select
                      value={courseStatusFilter}
                      onChange={(e) => setCourseStatusFilter(e.target.value)}
                      style={{ padding: '0.55rem 0.85rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem', fontWeight: 600, color: '#0B2A6F' }}
                    >
                      <option value="All">All Statuses</option>
                      {ADMIN_COURSE_STATUSES.map((statusOption) => (
                        <option key={statusOption} value={statusOption}>{statusOption}</option>
                      ))}
                    </select>
                    <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 600 }}>
                      Showing {filteredAdminCourses.length} of {coursesList.length}
                    </span>
                  </div>

                  {coursesError && (
                    <div style={{ background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '0.85rem 1.15rem', borderRadius: '10px', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 600 }}>{coursesError}</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '0.3rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => loadBackendCourses({ force: true })}
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {coursesLoading && coursesList.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748B', fontWeight: 500 }}>
                      Loading live courses from Spring Boot backend...
                    </div>
                  ) : filteredAdminCourses.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748B' }}>
                      {coursesList.length === 0
                        ? 'No courses returned by the backend catalog.'
                        : 'No courses match the active search or filter criteria.'}
                    </div>
                  ) : (
                    <div className={styles.tableWrapper}>
                      <table className={styles.dataTable}>
                        <thead>
                          <tr>
                            <th>Code</th>
                            <th>Course Title</th>
                            <th>Department &amp; Category</th>
                            <th>Status &amp; Modules</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAdminCourses.map((c) => {
                            const isHiddenFromPublic = isComingSoonCourse(c);
                            const statusColor =
                              c.status === COURSE_STATUS.OPEN
                                ? '#059669'
                                : c.status === COURSE_STATUS.COMPLETED
                                  ? '#475569'
                                  : c.status === COURSE_STATUS.CLOSED
                                    ? '#DC2626'
                                    : '#D97706';

                            return (
                              <tr key={c.id}>
                                <td><strong>{c.id}</strong></td>
                                <td>
                                  <div style={{ fontWeight: 600, color: '#101828' }}>{c.title}</div>
                                  <div style={{ fontSize: '0.75rem', color: '#667085' }}>
                                    {c.hours} hrs • {c.mode}{c.trainer ? ` • ${c.trainer}` : ''}
                                  </div>
                                </td>
                                <td>
                                  <span style={{ fontSize: '0.78rem', color: '#1D4ED8', background: '#EFF6FF', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>
                                    {c.domain} › {c.category}
                                  </span>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 700, fontSize: '0.78rem', color: statusColor }}>
                                    {c.status}
                                  </div>
                                  <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                                    {Array.isArray(c.modules) ? c.modules.length : 0} modules{isHiddenFromPublic ? ' • Hidden publicly' : ''}
                                  </div>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                                    {isHiddenFromPublic ? (
                                      <button
                                        type="button"
                                        disabled
                                        className="btn btn-ghost"
                                        style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', opacity: 0.5, cursor: 'not-allowed' }}
                                        title="Upcoming / Coming Soon courses are excluded from public pages."
                                      >
                                        Hidden
                                      </button>
                                    ) : (
                                      <Link to={`/courses/${encodeURIComponent(c.id)}`} className="btn btn-ghost" style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}>
                                        View
                                      </Link>
                                    )}
                                    <button
                                      type="button"
                                      className="btn btn-secondary"
                                      style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}
                                      disabled={Boolean(openingEditId)}
                                      onClick={() => startEditingCourse(c)}
                                    >
                                      {openingEditId === c.id ? 'Loading...' : 'Edit'}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-ghost"
                                      style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', color: '#DC2626' }}
                                      disabled={Boolean(openingEditId) || deleteCourseSubmitting}
                                      onClick={() => openDeleteCourseModal(c)}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </GlassCard>
              )}

              {/* TAB: Corporate Training CMS (ADMIN ONLY) */}
              {activeTab === 'corporate-training' && (
                <GlassCard padding="lg">
                  <CmsSectionHeader
                    title="Corporate Training Management"
                    description={
                      <>
                        Add, edit, or delete corporate training records that appear dynamically on <strong>/corporate-training</strong>.
                      </>
                    }
                    viewLink="/corporate-training"
                    viewLabel="View Corporate Training"
                    onAdd={handleOpenAddCorporateTraining}
                    addLabel="Add Corporate Training"
                  />

                  {/* Admin Search and Year Filter Bar */}
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      placeholder="Filter by title, company, school, or trainer..."
                      value={trainingSearch}
                      onChange={(e) => setTrainingSearch(e.target.value)}
                      style={{ flex: '1 1 250px', padding: '0.55rem 0.85rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                    />
                    <select
                      value={trainingYearFilter}
                      onChange={(e) => setTrainingYearFilter(e.target.value)}
                      style={{ padding: '0.55rem 0.85rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem', fontWeight: 600, color: '#0B2A6F' }}
                    >
                      <option value="All">All Academic Years</option>
                      {Array.from(new Set(corporateTrainingsList.map((t) => t.year || getAcademicYearFromDate(t.startDate)).filter(Boolean)))
                        .sort((a, b) => b.localeCompare(a))
                        .map((yr) => (
                          <option key={yr} value={yr}>{yr}</option>
                        ))}
                    </select>
                  </div>

                  <div className={styles.tableWrapper}>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th style={{ width: '13%' }}>Date / Year</th>
                          <th style={{ width: '11%' }}>School</th>
                          <th style={{ width: '26%' }}>Training Title</th>
                          <th style={{ width: '18%' }}>Company Name</th>
                          <th style={{ width: '22%' }}>Trainers</th>
                          <th style={{ width: '10%' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {corporateTrainingsList
                          .filter((item) => {
                            const yr = item.year || getAcademicYearFromDate(item.startDate);
                            const matchesYear = trainingYearFilter === 'All' || yr === trainingYearFilter;
                            const q = trainingSearch.toLowerCase().trim();
                            const matchesSearch =
                              !q ||
                              item.title?.toLowerCase().includes(q) ||
                              item.company?.toLowerCase().includes(q) ||
                              item.school?.toLowerCase().includes(q) ||
                              item.trainers?.toLowerCase().includes(q);
                            return matchesYear && matchesSearch;
                          })
                          .sort((a, b) => {
                            const timeA = a.startDate ? new Date(a.startDate).getTime() : 0;
                            const timeB = b.startDate ? new Date(b.startDate).getTime() : 0;
                            return timeB - timeA;
                          })
                          .map((item) => (
                            <tr key={item.id}>
                              <td>
                                <strong style={{ color: '#0F172A', display: 'block', fontSize: '0.82rem' }}>
                                  {item.startDate || item.year || '—'}
                                </strong>
                                <span style={{ fontSize: '0.72rem', color: '#64748B' }}>
                                  {item.year || getAcademicYearFromDate(item.startDate)}
                                </span>
                              </td>
                              <td>
                                <span className="tag tag-cyan" style={{ fontSize: '0.72rem' }}>{item.school}</span>
                              </td>
                              <td>
                                <div style={{ fontWeight: 600, color: '#101828', fontSize: '0.88rem' }}>{item.title}</div>
                                {item.description && (
                                  <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.2rem' }}>{item.description}</div>
                                )}
                              </td>
                              <td>
                                <span style={{ fontWeight: 600, color: '#0B2A6F', fontSize: '0.84rem' }}>{item.company}</span>
                              </td>
                              <td>
                                <div style={{ fontSize: '0.8rem', color: '#334155', maxHeight: '70px', overflowY: 'auto', lineHeight: '1.4' }}>
                                  {item.trainers}
                                </div>
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                  <button
                                    className="btn btn-secondary"
                                    style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}
                                    onClick={() => handleOpenEditCorporateTraining(item)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    className="btn btn-ghost"
                                    style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', color: '#DC2626' }}
                                    onClick={() => setDeletingCorporateTraining(item)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </GlassCard>
              )}

              {/* TAB 2: Course Enquiries & Queries (ADMIN ONLY) */}
              {activeTab === 'enquiries' && (
                <GlassCard padding="lg">
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h3 style={{ color: '#111', fontSize: '1.25rem', fontWeight: 700 }}>Course Enquiries &amp; Queries</h3>
                    <p style={{ color: '#667085', fontSize: '0.85rem' }}>
                      Questions submitted by students, engineers, and corporate delegates via the "Enquire Now" modal.
                    </p>
                  </div>

                  {enquiriesList.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748B' }}>
                      <p>No enquiries received yet. Queries submitted via course cards will appear here.</p>
                    </div>
                  ) : (
                    <div className={styles.tableWrapper}>
                      <table className={styles.dataTable}>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>User Details</th>
                            <th>Associated Course</th>
                            <th>Message / Query</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {enquiriesList.map((enq) => (
                            <tr key={enq.id}>
                              <td style={{ fontSize: '0.8rem', color: '#64748B', whiteSpace: 'nowrap' }}>
                                {new Date(enq.createdAt).toLocaleDateString()}
                              </td>
                              <td>
                                <div style={{ fontWeight: 700, color: '#0F172A' }}>{enq.name}</div>
                                <div style={{ fontSize: '0.78rem', color: '#1D4ED8' }}>{enq.email}</div>
                                <div style={{ fontSize: '0.78rem', color: '#64748B' }}><PhoneIcon size={13} /> {enq.phone} • {enq.designation}</div>
                              </td>
                              <td>
                                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{enq.courseTitle}</div>
                                <span className="tag tag-cyan" style={{ fontSize: '0.68rem' }}>{enq.courseId}</span>
                              </td>
                              <td>
                                <div style={{ fontSize: '0.82rem', color: '#334155', maxWidth: '300px', lineHeight: 1.4 }}>
                                  <strong>[{enq.queryType || 'Enquiry'}]:</strong> {enq.message}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`${styles.statusPill} ${
                                    enq.status === 'RESPONDED'
                                      ? styles.statusSuccess
                                      : enq.status === 'IN_REVIEW'
                                      ? styles.statusPending
                                      : styles.statusInfo
                                  }`}
                                >
                                  {enq.status || 'SUBMITTED'}
                                </span>
                              </td>
                              <td>
                                <select
                                  value={enq.status || 'SUBMITTED'}
                                  onChange={(e) => handleUpdateQueryStatus(enq.id, e.target.value)}
                                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.78rem', borderRadius: '6px', border: '1px solid #CBD5E1' }}
                                >
                                  <option value="SUBMITTED">Submitted</option>
                                  <option value="IN_REVIEW">In Review</option>
                                  <option value="RESPONDED">Responded</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </GlassCard>
              )}

              {/* TAB 3: Previous Programs Management (ADMIN ONLY) */}
              {activeTab === 'programs' && (
                <GlassCard padding="lg">
                  <CmsSectionHeader
                    title="Previous Programs CMS"
                    description={
                      <>
                        Manage landmark corporate cohorts and training programs displayed on the public <strong>/about</strong> page.
                      </>
                    }
                    viewLink="/about#previous-programs"
                    viewLabel="View About Page"
                    onAdd={handleOpenAddProgram}
                    addLabel="Add Program"
                  />

                  <div className={styles.tableWrapper}>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th style={{ width: '80px' }}>Image</th>
                          <th>Program Title &amp; Client</th>
                          <th>Category &amp; Year</th>
                          <th>Participants</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {programsList.map((prog) => (
                          <tr key={prog.id}>
                            <td>
                              <img
                                src={prog.image}
                                alt={prog.title}
                                style={{ width: '64px', height: '48px', objectFit: 'cover', borderRadius: '6px' }}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: 700, color: '#0F172A' }}>{prog.title}</div>
                              <div style={{ fontSize: '0.78rem', color: '#1D4ED8' }}><BuildingIcon size={14} /> {prog.clientOrCohort}</div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{prog.category}</div>
                              <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{prog.date || prog.year}</div>
                            </td>
                            <td style={{ fontSize: '0.82rem', color: '#475569' }}>
                              {prog.participantsCount || 'Corporate Trainees'}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.4rem' }}>
                                <button
                                  className="btn btn-secondary"
                                  style={{ padding: '0.25rem 0.6rem', fontSize: '0.78rem' }}
                                  onClick={() => handleOpenEditProgram(prog)}
                                >
                                  Edit
                                </button>
                                <button
                                  className="btn btn-ghost"
                                  style={{ padding: '0.25rem 0.6rem', fontSize: '0.78rem', color: '#DC2626' }}
                                  onClick={() => setDeletingProgram(prog)}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </GlassCard>
              )}

              {/* TAB 4: Gallery CMS (ADMIN ONLY) */}
              {activeTab === 'gallery' && (
                <GlassCard padding="lg">
                  <CmsSectionHeader
                    title="Gallery CMS"
                    description={
                      <>
                        Add, edit, or delete photos that appear on <strong>/gallery</strong>.
                      </>
                    }
                    viewLink="/gallery"
                    viewLabel="View Gallery"
                    onAdd={handleOpenAddPhoto}
                    addLabel="Add Photo"
                  />

                  <div className={styles.tableWrapper}>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th style={{ width: '80px' }}>Thumbnail</th>
                          <th>Title &amp; Description</th>
                          <th>Category</th>
                          <th>Date</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {galleryList.map((photo) => (
                          <tr key={photo.id}>
                            <td>
                              <img
                                src={photo.src || photo.imageUrl}
                                alt={photo.title}
                                style={{ width: '64px', height: '48px', objectFit: 'cover', borderRadius: '6px' }}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: 600, color: '#101828' }}>{photo.title}</div>
                              <div style={{ fontSize: '0.78rem', color: '#667085' }}>{photo.description}</div>
                            </td>
                            <td>
                              <span className="tag tag-blue" style={{ fontSize: '0.72rem' }}>{photo.category}</span>
                            </td>
                            <td style={{ fontSize: '0.78rem', color: '#64748B' }}>
                              {photo.createdAt ? new Date(photo.createdAt).toLocaleDateString() : 'Active'}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.4rem' }}>
                                <button className="btn btn-secondary" style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }} onClick={() => handleOpenEditPhoto(photo)}>
                                  Edit
                                </button>
                                <button className="btn btn-ghost" style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', color: '#DC2626' }} onClick={() => setDeletingPhotoItem(photo)}>
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </GlassCard>
              )}

              {/* BANNERS MANAGEMENT */}
              {activeTab === 'banners' && (
                <GlassCard padding="lg">
                  <CmsSectionHeader
                    title="Banners"
                    description={
                      <>
                        Manage the slides shown in the homepage Hero. Only <strong>active</strong> banners appear, ordered by their display order.
                      </>
                    }
                    viewLink="/"
                    viewLabel="View Banners"
                    onAdd={handleOpenAddBanner}
                    addLabel="Add Banner"
                  />

                  <div className={styles.tableWrapper}>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th style={{ width: '80px' }}>Preview</th>
                          <th>Title</th>
                          <th>Description</th>
                          <th>Status</th>
                          <th style={{ width: '90px' }}>Order</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bannersList.map((banner) => (
                          <tr key={banner.id}>
                            <td>
                              <img
                                src={banner.src || banner.imageUrl}
                                alt={banner.alt || banner.title}
                                style={{ width: '96px', height: '48px', objectFit: 'cover', borderRadius: '6px' }}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: 600, color: '#101828' }}>{banner.title || 'Untitled Banner'}</div>
                              <div style={{ fontSize: '0.72rem', color: '#98A2B3' }}>{banner.isCustom ? 'Custom' : 'Default'}</div>
                            </td>
                            <td style={{ fontSize: '0.8rem', color: '#667085' }}>{banner.description || '—'}</td>
                            <td>
                              <span className={`${styles.statusPill} ${banner.isActive !== false ? styles.statusSuccess : styles.statusPending}`}>
                                {banner.isActive !== false ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0B2A6F', minWidth: '16px' }}>{banner.order}</span>
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                  <button
                                    type="button"
                                    aria-label="Move banner up"
                                    onClick={() => handleMoveBanner(banner, 'up')}
                                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#475569', padding: '0', lineHeight: 0.7 }}
                                  >
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15" /></svg>
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Move banner down"
                                    onClick={() => handleMoveBanner(banner, 'down')}
                                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#475569', padding: '0', lineHeight: 0.7 }}
                                  >
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                                  </button>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <button className="btn btn-secondary" style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }} onClick={() => handleOpenEditBanner(banner)}>
                                  Edit
                                </button>
                                <button
                                  className="btn btn-ghost"
                                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', color: banner.isActive !== false ? '#B45309' : '#059669' }}
                                  onClick={() => handleToggleBannerActive(banner)}
                                >
                                  {banner.isActive !== false ? 'Deactivate' : 'Activate'}
                                </button>
                                <button className="btn btn-ghost" style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', color: '#DC2626' }} onClick={() => setDeletingBannerItem(banner)}>
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </GlassCard>
              )}

              {/* TAB 5: Users Management */}
              {activeTab === 'users' && (
                <GlassCard padding="lg">
                  <h3 style={{ color: '#111', fontSize: '1.25rem', fontWeight: 700, marginBottom: '1.5rem' }}>Registered Users</h3>
                  <div className={styles.tableWrapper}>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Role</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {usersList.length === 0 ? (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: '#64748B' }}>
                              Server user management endpoint is not available yet.
                            </td>
                          </tr>
                        ) : (
                          usersList.map((u) => (
                            <tr key={u.id}>
                              <td><strong>{u.name}</strong></td>
                              <td>{u.email}</td>
                              <td><span className="tag tag-cyan">{u.role}</span></td>
                              <td><span style={{ color: '#059669', fontWeight: 700 }}>ACTIVE</span></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </GlassCard>
              )}

              {/* TAB: Corporate Testimonials (ADMIN ONLY) */}
              {activeTab === 'testimonials' && (
                <GlassCard padding="lg">
                  <CmsSectionHeader
                    title="Corporate Testimonials Management"
                    description={
                      <>
                        Add, edit, or delete corporate client testimonials displayed dynamically on <strong>/corporate-testimonials</strong>.
                      </>
                    }
                    viewLink="/corporate-testimonials"
                    viewLabel="View Testimonials"
                    onAdd={handleOpenAddTestimonial}
                    addLabel="Add Testimonial"
                  />

                  {/* Search filter */}
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      placeholder="Filter by executive name, company, designation, or quote..."
                      value={testimonialSearch}
                      onChange={(e) => setTestimonialSearch(e.target.value)}
                      style={{ flex: '1 1 300px', padding: '0.55rem 0.85rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                    />
                  </div>

                  <div className={styles.tableWrapper}>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th style={{ width: '22%' }}>Executive & Designation</th>
                          <th style={{ width: '20%' }}>Company / Organization</th>
                          <th style={{ width: '46%' }}>Testimonial Quote</th>
                          <th style={{ width: '12%' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {testimonialsList
                          .filter((item) => {
                            const q = testimonialSearch.toLowerCase().trim();
                            if (!q) return true;
                            return (
                              item.name?.toLowerCase().includes(q) ||
                              item.designation?.toLowerCase().includes(q) ||
                              item.company?.toLowerCase().includes(q) ||
                              item.quote?.toLowerCase().includes(q)
                            );
                          })
                          .map((item) => (
                            <tr key={item.id}>
                              <td>
                                <strong style={{ color: '#0F172A', display: 'block', fontSize: '0.88rem' }}>
                                  {item.name}
                                </strong>
                                <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
                                  {item.designation}
                                </span>
                              </td>
                              <td>
                                <span style={{ fontWeight: 600, color: '#0B2A6F', fontSize: '0.84rem' }}>
                                  {item.company}
                                </span>
                              </td>
                              <td>
                                <div style={{ fontSize: '0.82rem', color: '#334155', fontStyle: 'italic', lineHeight: '1.4' }}>
                                  &ldquo;{item.quote.length > 150 ? item.quote.substring(0, 150) + '...' : item.quote}&rdquo;
                                </div>
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                  <button
                                    className="btn btn-secondary"
                                    style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}
                                    onClick={() => handleOpenEditTestimonial(item)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    className="btn btn-ghost"
                                    style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', color: '#DC2626' }}
                                    onClick={() => setDeletingTestimonial(item)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        {testimonialsList.length === 0 && (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: '#64748B' }}>
                              No testimonials found. Click "Add Testimonial" to create your first entry.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </GlassCard>
              )}

              {/* TAB: University Rankings & Accreditations (ADMIN ONLY) */}
              {activeTab === 'rankings' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
                  {/* Top: Featured NAAC Accreditation Card */}
                  <GlassCard padding="lg">
                    <CmsSectionHeader
                      badge="Featured Accreditation"
                      badgeNote="Displayed in prime hero spotlight on /about"
                      title={`${(naacDataState || getNaacData()).agency} — ${(naacDataState || getNaacData()).fullName}`}
                      viewLink="/about#rankings"
                      viewLabel="View About Page"
                      onAdd={handleOpenEditNaac}
                      addLabel="Edit NAAC Accreditation"
                      addIcon={null}
                    />

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', background: '#F8FAFC', padding: '1.25rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                      <div>
                        <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Grade Awarded</span>
                        <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#D97706' }}>
                          {(naacDataState || getNaacData()).grade}
                        </div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Accreditation Score</span>
                        <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0F2252' }}>
                          {(naacDataState || getNaacData()).score}
                        </div>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Assessment Cycle / Year</span>
                        <div style={{ fontSize: '1.05rem', fontWeight: 600, color: '#334155' }}>
                          {(naacDataState || getNaacData()).cycle}
                        </div>
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>Institutional Citation</span>
                        <p style={{ margin: 0, fontSize: '0.86rem', color: '#475569', lineHeight: '1.5' }}>
                          {(naacDataState || getNaacData()).description}
                        </p>
                      </div>
                    </div>
                  </GlassCard>

                  {/* Lower: Institutional Rankings Records */}
                  <GlassCard padding="lg">
                    <CmsSectionHeader
                      title="National & International Ranking Records"
                      description={
                        <>
                          Manage official rankings (NIRF, QS, Times Higher Education, Shanghai ARWU) shown on <strong>/about#rankings</strong>.
                        </>
                      }
                      viewLink="/about#rankings"
                      viewLabel="View About Page"
                      onAdd={handleOpenAddRanking}
                      addLabel="Add Ranking"
                    />

                    {/* Search & Scope Filter */}
                    <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        placeholder="Search by ranking agency, rank position, subject, or year..."
                        value={rankingSearch}
                        onChange={(e) => setRankingSearch(e.target.value)}
                        style={{ flex: '1 1 300px', padding: '0.55rem 0.85rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                      />
                    </div>

                    <div className={styles.tableWrapper}>
                      <table className={styles.dataTable}>
                        <thead>
                          <tr>
                            <th style={{ width: '18%' }}>Agency & Year</th>
                            <th style={{ width: '14%' }}>Rank / Position</th>
                            <th style={{ width: '18%' }}>Category / Field</th>
                            <th style={{ width: '14%' }}>Scope</th>
                            <th style={{ width: '24%' }}>Official Description</th>
                            <th style={{ width: '12%' }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rankingsListState
                            .filter((item) => {
                              const q = rankingSearch.toLowerCase().trim();
                              if (!q) return true;
                              return (
                                item.agency?.toLowerCase().includes(q) ||
                                String(item.year || '').toLowerCase().includes(q) ||
                                item.rank?.toLowerCase().includes(q) ||
                                item.category?.toLowerCase().includes(q) ||
                                item.scope?.toLowerCase().includes(q) ||
                                item.description?.toLowerCase().includes(q)
                              );
                            })
                            .map((item) => (
                              <tr key={item.id}>
                                <td>
                                  <strong style={{ color: '#0F172A', display: 'block', fontSize: '0.88rem' }}>
                                    {item.agency}
                                  </strong>
                                  <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
                                    {item.year || 'Latest'}
                                  </span>
                                </td>
                                <td>
                                  <span style={{ display: 'inline-block', fontWeight: 800, color: '#0B2A6F', fontSize: '0.92rem', padding: '0.2rem 0.55rem', background: '#EFF6FF', borderRadius: '6px', border: '1px solid #BFDBFE' }}>
                                    {item.rank}
                                  </span>
                                </td>
                                <td>
                                  <span style={{ fontWeight: 600, color: '#1E293B', fontSize: '0.84rem' }}>
                                    {item.category}
                                  </span>
                                </td>
                                <td>
                                  <span
                                    className="tag"
                                    style={{
                                      fontSize: '0.74rem',
                                      fontWeight: 600,
                                      background: item.scope === 'International' ? '#F3E8FF' : '#E0F2FE',
                                      color: item.scope === 'International' ? '#6B21A8' : '#0369A1',
                                      border: `1px solid ${item.scope === 'International' ? '#D8B4FE' : '#BAE6FD'}`,
                                    }}
                                  >
                                    {item.scope || 'National'}
                                  </span>
                                </td>
                                <td>
                                  <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: '1.4' }}>
                                    {item.description || '—'}
                                  </div>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                                    <button
                                      className="btn btn-secondary"
                                      style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}
                                      onClick={() => handleOpenEditRanking(item)}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      className="btn btn-ghost"
                                      style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem', color: '#DC2626' }}
                                      onClick={() => setDeletingRanking(item)}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          {rankingsListState.length === 0 && (
                            <tr>
                              <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: '#64748B' }}>
                                No ranking records found. Click "Add Ranking Record" to create your first entry.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </GlassCard>
                </div>
              )}
            </>
          )}

          {/* ====================================================
              STUDENT / CORPORATE LEARNER VIEW
             ==================================================== */}
          {!isAdmin && (
            <div>
              <div className={styles.tabsWrapper}>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'my-courses' || activeTab === 'courses' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('my-courses')}
                >
                  <BookIcon size={16} />
                  Enrolled Programs
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'saved-courses' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('saved-courses')}
                >
                  <StarIcon size={16} />
                  Saved Courses ({savedCourses.length})
                </button>
                <button
                  className={`${styles.tabBtn} ${activeTab === 'my-queries' ? styles.tabBtnActive : ''}`}
                  onClick={() => setActiveTab('my-queries')}
                >
                  <MessageIcon size={16} />
                  My Course Queries ({userEnquiries.length})
                </button>
              </div>

              {/* STUDENT TAB 1: Enrolled Courses */}
              {(activeTab === 'my-courses' || activeTab === 'courses') && (
                <GlassCard padding="lg">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                    <h3 style={{ color: '#111', fontSize: '1.25rem', fontWeight: 700 }}>Your Enrolled Training Programs</h3>
                    <Link to="/courses" className="btn btn-primary">
                      Explore New Courses
                    </Link>
                  </div>

                  <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748B', border: '1px dashed #CBD5E1', borderRadius: '12px', background: '#F8FAFC' }}>
                    <p style={{ margin: '0 0 0.75rem', fontWeight: 600, color: '#0F172A' }}>
                      No server-verified enrollments found yet.
                    </p>
                    <p style={{ margin: '0 0 1.25rem', fontSize: '0.88rem' }}>
                      Online course enrollment and payment integration are pending backend implementation.
                    </p>
                    <Link to="/courses" className="btn btn-primary">
                      Browse Training Catalog
                    </Link>
                  </div>
                </GlassCard>
              )}

              {/* STUDENT TAB 2: Saved Courses */}
              {activeTab === 'saved-courses' && (
                <GlassCard padding="lg">
                  <h3 style={{ color: '#111', fontSize: '1.25rem', fontWeight: 700, marginBottom: '1.5rem' }}>Interested &amp; Saved Courses</h3>
                  {savedCourses.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748B' }}>
                      <p>You haven't saved any courses yet.</p>
                      <Link to="/courses" className="btn btn-primary" style={{ marginTop: '0.5rem' }}>Browse Courses</Link>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
                      {savedCourses.map((c) => (
                        <div key={c.id} style={{ border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1.25rem' }}>
                          <span className="tag tag-blue">{c.domain}</span>
                          <h4>{c.title}</h4>
                          <Link to={`/courses/${c.id}`} className="btn btn-primary" style={{ marginTop: '0.75rem' }}>View Course</Link>
                        </div>
                      ))}
                    </div>
                  )}
                </GlassCard>
              )}

              {/* STUDENT TAB 3: My Course Queries */}
              {activeTab === 'my-queries' && (
                <GlassCard padding="lg">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                    <h3 style={{ color: '#111', fontSize: '1.25rem', fontWeight: 700 }}>Your Course Queries</h3>
                    <Link to="/courses" className="btn btn-secondary">Ask a Query on /courses</Link>
                  </div>

                  {userEnquiries.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748B' }}>
                      <p>You have not submitted any course queries yet. Click <strong>"Enquire Now"</strong> on any course card to ask questions.</p>
                    </div>
                  ) : (
                    <div className={styles.tableWrapper}>
                      <table className={styles.dataTable}>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Course</th>
                            <th>Query Details</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {userEnquiries.map((q) => (
                            <tr key={q.id}>
                              <td>{new Date(q.createdAt).toLocaleDateString()}</td>
                              <td>
                                <strong>{q.courseTitle}</strong>
                                <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{q.courseId}</div>
                              </td>
                              <td style={{ fontSize: '0.85rem' }}>
                                <strong>[{q.queryType || 'Query'}]:</strong> {q.message}
                              </td>
                              <td>
                                <span className={`${styles.statusPill} ${q.status === 'RESPONDED' ? styles.statusSuccess : styles.statusPending}`}>
                                  {q.status || 'SUBMITTED'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </GlassCard>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ====================================================
          MODAL: ADD NEW PREVIOUS PROGRAM (ADMIN ONLY)
         ==================================================== */}
      {showProgramModal && (
        <AdminModal
          open={showProgramModal}
          onClose={() => setShowProgramModal(false)}
          title="Add Landmark Previous Program"
          isEdit={!!editingProgram}
          editTitle="Edit Landmark Previous Program"
          onSubmit={handleSaveProgramSubmit}
          error={progError}
          submitLabel="Publish Program to /about"
          submitEditLabel="Save Changes"
        >
          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Program Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Lucas TVS Management Multiplier Program"
              value={progTitle}
              onChange={(e) => setProgTitle(e.target.value)}
              className={modalStyles.input}
            />
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Client / Corporate Cohort</label>
              <input
                type="text"
                placeholder="e.g. Lucas TVS Ltd."
                value={progClient}
                onChange={(e) => setProgClient(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Category</label>
              <select
                value={progCategory}
                onChange={(e) => setProgCategory(e.target.value)}
                className={modalStyles.select}
              >
                <option value="Corporate Training">Corporate Training</option>
                <option value="Technology">Technology</option>
                <option value="Management">Management</option>
                <option value="Leadership & Personality">Leadership & Personality</option>
                <option value="Events">Events</option>
              </select>
            </div>
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Date &amp; Month</label>
              <input
                type="text"
                placeholder="e.g. February 2026"
                value={progDate}
                onChange={(e) => setProgDate(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Participants Summary</label>
              <input
                type="text"
                placeholder="e.g. 48 Senior Managers"
                value={progCount}
                onChange={(e) => setProgCount(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Program Description *</label>
            <textarea
              required
              placeholder="Details of the executive upskilling session and training conducted..."
              value={progDesc}
              onChange={(e) => setProgDesc(e.target.value)}
              className={modalStyles.textarea}
            />
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Key Outcomes (One per line)</label>
            <textarea
              placeholder="Empowered 48 managers with operational delegation tools&#10;Awarded verified VIT-TEC Completion Credentials"
              value={progOutcomes}
              onChange={(e) => setProgOutcomes(e.target.value)}
              className={modalStyles.textarea}
              style={{ minHeight: '60px' }}
            />
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Upload Photo</label>
            <input type="file" accept="image/*" onChange={handleProgramImageFileChange} className={modalStyles.file} />
            {progImage && (
              <div style={{ marginTop: '0.5rem' }}>
                <img src={progImage} alt="Preview" className={modalStyles.preview} />
              </div>
            )}
          </div>
        </AdminModal>
      )}

      {/* ====================================================
          MODAL: ADD NEW COURSE (ADMIN ONLY)
         ==================================================== */}
      {showAddModal && (
        <AdminModal
          open={showAddModal}
          onClose={() => {
            if (!newCourseSubmitting) setShowAddModal(false);
          }}
          title="Add New Training Course"
          onSubmit={handleCreateNewCourse}
          error={addCourseError}
          submitLabel="Publish Course"
          submitting={newCourseSubmitting}
          submittingLabel="Publishing Course..."
          maxWidth="760px"
        >
          <datalist id="admin-course-categories">
            {adminCourseCategories.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Course Code / ID *</label>
              <input
                type="text"
                required
                maxLength={32}
                placeholder="e.g. TECH-105"
                value={newCourse.id}
                onChange={(e) => setNewCourse({ ...newCourse, id: e.target.value.toUpperCase() })}
                className={modalStyles.input}
              />
              <span style={{ fontSize: '0.72rem', color: '#64748B' }}>
                Uppercase letters, digits, hyphens, or underscores (immutable after creation).
              </span>
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Course Title *</label>
              <input
                type="text"
                required
                maxLength={200}
                placeholder="e.g. Applied Python Programming for Data Analytics"
                value={newCourse.title}
                onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Department *</label>
              <select
                value={newCourse.domain}
                onChange={(e) => setNewCourse({ ...newCourse, domain: e.target.value })}
                className={modalStyles.select}
              >
                <option value={COURSE_DOMAINS.TECHNOLOGY}>Technology</option>
                <option value={COURSE_DOMAINS.MANAGEMENT}>Management</option>
                <option value={COURSE_DOMAINS.LEADERSHIP}>Leadership &amp; Personality</option>
              </select>
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Category *</label>
              <input
                type="text"
                required
                maxLength={150}
                list="admin-course-categories"
                placeholder="e.g. Data Science & AI"
                value={newCourse.category}
                onChange={(e) => setNewCourse({ ...newCourse, category: e.target.value })}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row3}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Hours *</label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={newCourse.hours}
                onChange={(e) => setNewCourse({ ...newCourse, hours: e.target.value })}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Delivery Mode *</label>
              <select
                value={newCourse.mode}
                onChange={(e) => setNewCourse({ ...newCourse, mode: e.target.value })}
                className={modalStyles.select}
              >
                {COURSE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m.charAt(0).toUpperCase() + m.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Status *</label>
              <select
                value={newCourse.status}
                onChange={(e) => setNewCourse({ ...newCourse, status: e.target.value })}
                className={modalStyles.select}
              >
                {ADMIN_COURSE_STATUSES.map((statusOption) => (
                  <option key={statusOption} value={statusOption}>
                    {statusOption}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Trainer / Faculty</label>
              <input
                type="text"
                maxLength={200}
                placeholder="e.g. Dr. A. Sundaram"
                value={newCourse.trainer}
                onChange={(e) => setNewCourse({ ...newCourse, trainer: e.target.value })}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Keywords (comma-separated)</label>
              <input
                type="text"
                placeholder="e.g. Python, Analytics, Machine Learning"
                value={newCourse.keywordsText}
                onChange={(e) => setNewCourse({ ...newCourse, keywordsText: e.target.value })}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row3}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Coordinator Name</label>
              <input
                type="text"
                maxLength={150}
                placeholder="Optional"
                value={newCourse.contactPerson}
                onChange={(e) => setNewCourse({ ...newCourse, contactPerson: e.target.value })}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Coordinator Email</label>
              <input
                type="email"
                maxLength={255}
                placeholder="Optional"
                value={newCourse.contactEmail}
                onChange={(e) => setNewCourse({ ...newCourse, contactEmail: e.target.value })}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Coordinator Phone</label>
              <input
                type="text"
                maxLength={40}
                placeholder="Optional"
                value={newCourse.contactNumber}
                onChange={(e) => setNewCourse({ ...newCourse, contactNumber: e.target.value })}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Course Image &amp; Syllabus PDF</label>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '0.65rem 0.85rem', fontSize: '0.78rem', color: '#475569' }}>
              <div>Course image and syllabus PDF uploads are deferred to a later release. Default institutional domain artwork will be shown on public course pages.</div>
              <input type="file" disabled className={modalStyles.file} style={{ marginTop: '0.45rem', opacity: 0.55 }} aria-label="Course image upload deferred" />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Short Description</label>
            <textarea
              maxLength={2000}
              value={newCourse.shortDescription}
              onChange={(e) => setNewCourse({ ...newCourse, shortDescription: e.target.value })}
              className={modalStyles.textarea}
              style={{ minHeight: '60px' }}
            />
          </div>

          <CourseContentEditor
            learnItems={newCourseLearn}
            setLearnItems={setNewCourseLearn}
            moduleItems={newCourseModules}
            setModuleItems={setNewCourseModules}
            featureItems={newCourseFeatures}
            setFeatureItems={setNewCourseFeatures}
          />
        </AdminModal>
      )}

      {/* ====================================================
          MODAL: ADD / EDIT GALLERY PHOTO (ADMIN ONLY)
         ==================================================== */}
      {showPhotoModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(7, 27, 74, 0.8)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', overflowY: 'auto' }}>
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', boxShadow: '0 20px 48px rgba(7, 27, 74, 0.25)', padding: '1.75rem', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', color: '#0B2A6F' }}>
            <div style={{ borderBottom: '1px solid #E2E8F0', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, color: '#0B2A6F', fontWeight: 700, fontSize: '1.15rem' }}>{editingPhoto ? 'Edit Gallery Photo' : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  <PlusIcon size={17} />
                  Add New Gallery Photo
                </span>
              )}</h3>
            </div>
            {photoError && <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', padding: '0.6rem 1rem', borderRadius: '8px', color: '#B91C1C', fontSize: '0.85rem', marginBottom: '1rem' }}>{photoError}</div>}
            <form onSubmit={handleSavePhotoSubmit}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'flex-start' }}>
                {/* LEFT: Photo Upload / Preview */}
                <div style={{ flex: '1 1 230px', minWidth: '230px' }}>
                  <label style={{ display: 'block' }}>
                    <div style={{ border: '2px dashed #CBD5E1', background: '#F8FAFC', borderRadius: '12px', padding: '1.25rem', minHeight: '200px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', cursor: 'pointer', boxSizing: 'border-box', transition: 'border-color 0.2s ease' }}>
                      <input type="file" accept="image/*" onChange={handleImageFileChange} aria-label="Upload Photo" style={{ display: 'none' }} />
                      {photoImagePreview ? (
                        <>
                          <img src={photoImagePreview} alt="Preview" style={{ maxHeight: '160px', maxWidth: '100%', borderRadius: '8px', objectFit: 'cover', marginBottom: '0.5rem' }} />
                          <span style={{ fontSize: '0.78rem', color: '#0B2A6F', fontWeight: 600, display: 'block' }}>Click to replace photo</span>
                        </>
                      ) : (
                        <>
                          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg>
                          <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0B2A6F', marginTop: '0.75rem', display: 'block' }}>Upload Photo</span>
                          <span style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.25rem', display: 'block' }}>Click to select an image (JPG / PNG)</span>
                        </>
                      )}
                    </div>
                  </label>
                </div>

                {/* RIGHT: Title, Category, Description */}
                <div style={{ flex: '1 1 270px', minWidth: '260px' }}>
                  <div style={{ marginBottom: '0.9rem' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.35rem' }}>Title (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Corporate Management Program"
                      value={photoTitle}
                      onChange={(e) => setPhotoTitle(e.target.value)}
                      style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ marginBottom: '0.9rem' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.35rem' }}>Company / Organization (Conducted for) - Optional</label>
                    <input
                      type="text"
                      placeholder="e.g. Ford India, TCS"
                      value={photoCompany}
                      onChange={(e) => setPhotoCompany(e.target.value)}
                      style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ marginBottom: '0.9rem' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.35rem' }}>Category</label>
                    <select
                      value={photoCategory}                      style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    >
                      {GALLERY_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ marginBottom: '0.9rem' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.35rem' }}>Description *</label>
                    <textarea
                      required
                      placeholder="Details of the event/training session..."
                      value={photoDesc}
                      onChange={(e) => setPhotoDesc(e.target.value)}
                      style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', minHeight: '80px', resize: 'vertical', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setShowPhotoModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={photoSaving}>
                  {photoSaving ? 'Saving Photo...' : 'Save to Gallery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Photo Confirmation */}
      {deletingPhotoItem && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#0F2252', padding: '1.75rem', borderRadius: '14px', maxWidth: '420px', color: '#FFF' }}>
            <h4>Delete Gallery Photo?</h4>
            <p style={{ color: '#CBD5E1', fontSize: '0.85rem' }}>Are you sure you want to permanently delete this photo from the gallery?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button onClick={() => setDeletingPhotoItem(null)} className="btn btn-secondary">Cancel</button>
              <button onClick={handleConfirmDeletePhoto} className="btn btn-primary" style={{ background: '#DC2626' }}>Delete Photo</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Program Confirmation */}
      {deletingProgram && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#0F2252', padding: '1.75rem', borderRadius: '14px', maxWidth: '420px', color: '#FFF' }}>
            <h4>Delete Previous Program?</h4>
            <p style={{ color: '#CBD5E1', fontSize: '0.85rem' }}>Are you sure you want to delete <strong>{deletingProgram.title}</strong> from the About page?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button onClick={() => setDeletingProgram(null)} className="btn btn-secondary">Cancel</button>
              <button onClick={handleConfirmDeleteProgram} className="btn btn-primary" style={{ background: '#DC2626' }}>Delete Program</button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: ADD / EDIT BANNER (ADMIN ONLY)
         ==================================================== */}
      {showBannerModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(7, 27, 74, 0.8)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', overflowY: 'auto' }}>
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', boxShadow: '0 20px 48px rgba(7, 27, 74, 0.25)', padding: '1.75rem', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', color: '#0B2A6F' }}>
            <div style={{ borderBottom: '1px solid #E2E8F0', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, color: '#0B2A6F', fontWeight: 700, fontSize: '1.15rem' }}>{editingBanner ? 'Edit Banner' : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  <PlusIcon size={17} />
                  Add Banner
                </span>
              )}</h3>
            </div>
            {bannerError && <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', padding: '0.6rem 1rem', borderRadius: '8px', color: '#B91C1C', fontSize: '0.85rem', marginBottom: '1rem' }}>{bannerError}</div>}
            <form onSubmit={handleSaveBannerSubmit}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'flex-start' }}>
                {/* LEFT: Banner Image Upload / Preview */}
                <div style={{ flex: '1 1 230px', minWidth: '230px' }}>
                  <label style={{ display: 'block' }}>
                    <div style={{ border: '2px dashed #CBD5E1', background: '#F8FAFC', borderRadius: '12px', padding: '1.25rem', minHeight: '200px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', cursor: 'pointer', boxSizing: 'border-box', transition: 'border-color 0.2s ease' }}>
                      <input type="file" accept="image/*" onChange={handleBannerFileChange} aria-label="Upload Banner Image" style={{ display: 'none' }} />
                      {bannerImagePreview ? (
                        <>
                          <img src={bannerImagePreview} alt="Preview" style={{ maxHeight: '160px', maxWidth: '100%', borderRadius: '8px', objectFit: 'cover', marginBottom: '0.5rem' }} />
                          <span style={{ fontSize: '0.78rem', color: '#0B2A6F', fontWeight: 600, display: 'block' }}>Click to replace image</span>
                        </>
                      ) : (
                        <>
                          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg>
                          <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0B2A6F', marginTop: '0.75rem', display: 'block' }}>Upload Banner Image</span>
                          <span style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.25rem', display: 'block' }}>Click to select an image (JPG / PNG)</span>
                        </>
                      )}
                    </div>
                  </label>
                </div>

                {/* RIGHT: Title, Alt Text, Description, Active, Order */}
                <div style={{ flex: '1 1 270px', minWidth: '260px' }}>
                  <div style={{ marginBottom: '0.9rem' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.35rem' }}>Banner Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Corporate Training"
                      value={bannerTitle}
                      onChange={(e) => setBannerTitle(e.target.value)}
                      style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ marginBottom: '0.9rem' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.35rem' }}>Alt Text (accessibility)</label>
                    <input
                      type="text"
                      placeholder="Description of the banner image for screen readers"
                      value={bannerAlt}
                      onChange={(e) => setBannerAlt(e.target.value)}
                      style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ marginBottom: '0.9rem' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.35rem' }}>Description (optional)</label>
                    <textarea
                      placeholder="Brief description of this slide (not displayed on current hero design)"
                      value={bannerDesc}
                      onChange={(e) => setBannerDesc(e.target.value)}
                      style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', minHeight: '60px', resize: 'vertical', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.9rem', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={bannerActive}
                        onChange={(e) => setBannerActive(e.target.checked)}
                        style={{ width: '16px', height: '16px', accentColor: '#059669' }}
                      />
                      Active
                    </label>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0B2A6F', marginBottom: '0.2rem' }}>Order</label>
                      <input
                        type="number"
                        min="1"
                        value={bannerOrder}
                        onChange={(e) => setBannerOrder(parseInt(e.target.value, 10) || 1)}
                        style={{ width: '80px', padding: '0.5rem 0.6rem', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: '0.9rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setShowBannerModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={bannerSaving}>
                  {bannerSaving ? 'Saving Banner...' : 'Save Banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Banner Confirmation */}
      {deletingBannerItem && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#0F2252', padding: '1.75rem', borderRadius: '14px', maxWidth: '420px', color: '#FFF' }}>
            <h4>Delete Banner?</h4>
            <p style={{ color: '#CBD5E1', fontSize: '0.85rem' }}>Are you sure you want to permanently delete <strong>{deletingBannerItem.title || 'this banner'}</strong> from the homepage Hero?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button onClick={() => setDeletingBannerItem(null)} className="btn btn-secondary">Cancel</button>
              <button onClick={handleConfirmDeleteBanner} className="btn btn-primary" style={{ background: '#DC2626' }}>Delete Banner</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Course Confirmation (ADMIN ONLY) */}
      {deletingCourse && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: '#0F2252', padding: '1.75rem', borderRadius: '14px', maxWidth: '460px', width: '100%', color: '#FFF', border: '1px solid rgba(255,255,255,0.14)' }}>
            <h4 style={{ marginTop: 0, marginBottom: '0.65rem' }}>Delete Course Permanently?</h4>
            <p style={{ color: '#CBD5E1', fontSize: '0.88rem', lineHeight: 1.55, marginBottom: '0.75rem' }}>
              You are about to delete <strong>{deletingCourse.title}</strong> (Code: <code>{deletingCourse.id}</code>).
            </p>
            <p style={{ color: '#FCA5A5', fontSize: '0.8rem', lineHeight: 1.45, marginBottom: '1rem' }}>
              This permanently removes the course, curriculum modules, and outcomes from the Spring Boot database. This action cannot be undone.
            </p>
            {deleteCourseError && (
              <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', color: '#991B1B', padding: '0.6rem 0.85rem', borderRadius: '8px', fontSize: '0.82rem', marginBottom: '1rem' }}>
                {deleteCourseError}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button
                type="button"
                disabled={deleteCourseSubmitting}
                onClick={() => {
                  if (!deleteCourseSubmitting) {
                    setDeletingCourse(null);
                    setDeleteCourseError('');
                  }
                }}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteCourseSubmitting}
                onClick={handleConfirmDeleteCourse}
                className="btn btn-primary"
                style={{ background: '#DC2626', borderColor: '#DC2626' }}
              >
                {deleteCourseSubmitting ? 'Deleting Course...' : 'Delete Course'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: EDIT COURSE (ADMIN ONLY - WHITE THEME)
         ==================================================== */}
      {editingCourse && (
        <AdminModal
          open={Boolean(editingCourse)}
          onClose={() => {
            if (!editSubmitting) {
              setEditingCourse(null);
              setConfirmStaleOverwrite(false);
              setEditCourseError('');
            }
          }}
          title={`Edit Course: ${editingCourse.title || editingCourse.id}`}
          isEdit={true}
          onSubmit={handleUpdateCourse}
          error={editCourseError}
          submitEditLabel={confirmStaleOverwrite ? 'Overwrite & Save Changes' : 'Save Changes'}
          submittingLabel="Saving Changes..."
          submitting={editSubmitting}
          maxWidth="760px"
        >
          <datalist id="admin-course-categories">
            {adminCourseCategories.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Course Code / ID (Immutable)</label>
              <input
                type="text"
                value={editingCourse.id}
                disabled
                readOnly
                className={modalStyles.input}
                style={{ background: '#F1F5F9', color: '#475569', fontWeight: 700, cursor: 'not-allowed' }}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Course Title *</label>
              <input
                type="text"
                required
                maxLength={200}
                placeholder="e.g. Applied Python Programming for Data Analytics"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Department *</label>
              <select
                value={editDomain}
                onChange={(e) => setEditDomain(e.target.value)}
                className={modalStyles.select}
              >
                <option value={COURSE_DOMAINS.TECHNOLOGY}>Technology</option>
                <option value={COURSE_DOMAINS.MANAGEMENT}>Management</option>
                <option value={COURSE_DOMAINS.LEADERSHIP}>Leadership &amp; Personality</option>
              </select>
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Category *</label>
              <input
                type="text"
                required
                maxLength={150}
                list="admin-course-categories"
                placeholder="e.g. Data Science & AI"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row3}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Hours *</label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={editHours}
                onChange={(e) => setEditHours(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Delivery Mode *</label>
              <select
                value={editMode}
                onChange={(e) => setEditMode(e.target.value)}
                className={modalStyles.select}
              >
                {COURSE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m.charAt(0).toUpperCase() + m.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Status *</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className={modalStyles.select}
              >
                {ADMIN_COURSE_STATUSES.map((statusOption) => (
                  <option key={statusOption} value={statusOption}>
                    {statusOption}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Trainer / Faculty</label>
              <input
                type="text"
                maxLength={200}
                placeholder="e.g. Dr. A. Sundaram"
                value={editTrainer}
                onChange={(e) => setEditTrainer(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Keywords (comma-separated)</label>
              <input
                type="text"
                placeholder="e.g. Python, Analytics, Machine Learning"
                value={editKeywordsText}
                onChange={(e) => setEditKeywordsText(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row3}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Coordinator Name</label>
              <input
                type="text"
                maxLength={150}
                placeholder="Optional"
                value={editContactPerson}
                onChange={(e) => setEditContactPerson(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Coordinator Email</label>
              <input
                type="email"
                maxLength={255}
                placeholder="Optional"
                value={editContactEmail}
                onChange={(e) => setEditContactEmail(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Coordinator Phone</label>
              <input
                type="text"
                maxLength={40}
                placeholder="Optional"
                value={editContactNumber}
                onChange={(e) => setEditContactNumber(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Media, Syllabus &amp; Preserved Server Metadata</label>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '0.65rem 0.85rem', fontSize: '0.78rem', color: '#475569' }}>
              <div>
                <strong>Image:</strong> {editingCourse.image || 'Default institutional domain artwork'} &nbsp;•&nbsp;
                <strong>Syllabus PDF:</strong> {editingCourse.syllabusPdf?.name || 'None'}
              </div>
              <div style={{ marginTop: '0.25rem' }}>
                Media uploads are deferred. Existing image, PDF, pricing, dates, and batch sessions on the server are preserved automatically when saving.
              </div>
              <input type="file" disabled className={modalStyles.file} style={{ marginTop: '0.45rem', opacity: 0.55 }} aria-label="Course media upload deferred" />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Short Description</label>
            <textarea
              maxLength={2000}
              value={editShortDescription}
              onChange={(e) => setEditShortDescription(e.target.value)}
              className={modalStyles.textarea}
              style={{ minHeight: '60px' }}
            />
          </div>

          {/* Reusable Course Content & Learning Outcomes Editor */}
          <CourseContentEditor
            learnItems={editLearn}
            setLearnItems={setEditLearn}
            moduleItems={editModules}
            setModuleItems={setEditModules}
            featureItems={editFeatures}
            setFeatureItems={setEditFeatures}
          />
        </AdminModal>
      )}

      {/* ====================================================
          MODAL: ADD / EDIT CORPORATE TRAINING (ADMIN ONLY)
         ==================================================== */}
      {showCorporateTrainingModal && (
        <AdminModal
          open={showCorporateTrainingModal}
          onClose={() => setShowCorporateTrainingModal(false)}
          title="Add Corporate Training"
          onSubmit={handleSaveCorporateTrainingSubmit}
          error={trainingError}
          submitting={trainingSaving}
          submittingLabel="Saving Record..."
          submitLabel="Save Corporate Training"
        >
          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Start Date *</label>
              <input
                type="date"
                required
                value={trainingStartDate}
                onChange={(e) => setTrainingStartDate(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>End Date (Optional)</label>
              <input
                type="date"
                value={trainingEndDate}
                onChange={(e) => setTrainingEndDate(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row21}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>School / Center *</label>
              <input
                type="text"
                required
                placeholder="e.g. SELECT / SCOPE"
                value={trainingSchool}
                onChange={(e) => setTrainingSchool(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Company / Client Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Ford, Chennai / Lucas TVS"
                value={trainingCompany}
                onChange={(e) => setTrainingCompany(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Title of the Corporate Training *</label>
            <input
              type="text"
              required
              placeholder="e.g. Electric Motors for Electric Vehicles"
              value={trainingTitle}
              onChange={(e) => setTrainingTitle(e.target.value)}
              className={modalStyles.input}
            />
          </div>

          <div className={modalStyles.field}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <label className={modalStyles.label} style={{ marginBottom: 0 }}>Trainers *</label>
              <button type="button" onClick={handleAddTrainerField} className={modalStyles.addBtn}>
                + Add Trainer
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '160px', overflowY: 'auto' }}>
              {trainingTrainers.map((tr, index) => (
                <div key={index} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    required
                    placeholder={`Trainer ${index + 1} Name (e.g. Dr. Rajesh Kannan)`}
                    value={tr}
                    onChange={(e) => handleTrainerChange(index, e.target.value)}
                    className={modalStyles.input}
                  />
                  {trainingTrainers.length > 1 && (
                    <button type="button" onClick={() => handleRemoveTrainerField(index)} className={modalStyles.removeBtn}>
                      <XIcon size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Description / Outcomes (Optional)</label>
            <textarea
              placeholder="Additional details about the corporate training..."
              value={trainingDescription}
              onChange={(e) => setTrainingDescription(e.target.value)}
              className={modalStyles.textarea}
              style={{ minHeight: '60px' }}
            />
          </div>
        </AdminModal>
      )}

      {/* Delete Corporate Training Confirmation */}
      {deletingCorporateTraining && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#0F2252', padding: '1.75rem', borderRadius: '14px', maxWidth: '440px', color: '#FFF' }}>
            <h4>Delete Corporate Training Record?</h4>
            <p style={{ color: '#CBD5E1', fontSize: '0.85rem' }}>
              Are you sure you want to delete <strong>{deletingCorporateTraining.title}</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button onClick={() => setDeletingCorporateTraining(null)} className="btn btn-secondary">Cancel</button>
              <button onClick={handleConfirmDeleteCorporateTraining} className="btn btn-primary" style={{ background: '#DC2626' }}>Delete Record</button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: ADD / EDIT CORPORATE TESTIMONIAL (ADMIN ONLY)
         ==================================================== */}
      {showTestimonialModal && (
        <AdminModal
          open={showTestimonialModal}
          onClose={() => setShowTestimonialModal(false)}
          title="Add Corporate Testimonial"
          isEdit={!!editingTestimonial}
          editTitle="Edit Corporate Testimonial"
          onSubmit={handleSaveTestimonialSubmit}
          error={testimonialError}
          submitting={testimonialSaving}
          submittingLabel="Saving Testimonial..."
          submitLabel={editingTestimonial ? 'Update Testimonial' : 'Save Testimonial'}
        >
          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Executive / Author Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Rajesh Kannan / Dr. Priya Sundar"
                value={testimonialName}
                onChange={(e) => setTestimonialName(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Designation / Role</label>
              <input
                type="text"
                placeholder="e.g. Senior Vice President / Head of L&D"
                value={testimonialDesignation}
                onChange={(e) => setTestimonialDesignation(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Company / Corporate Partner *</label>
            <input
              type="text"
              required
              placeholder="e.g. Tata Consultancy Services / Renault Nissan / L&T"
              value={testimonialCompany}
              onChange={(e) => setTestimonialCompany(e.target.value)}
              className={modalStyles.input}
            />
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Testimonial Quote / Feedback *</label>
            <textarea
              required
              placeholder="Enter the delegate or partner review quote..."
              value={testimonialQuote}
              onChange={(e) => setTestimonialQuote(e.target.value)}
              className={modalStyles.textarea}
              style={{ minHeight: '100px' }}
            />
          </div>
        </AdminModal>
      )}

      {/* Delete Testimonial Confirmation */}
      {deletingTestimonial && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#0F2252', padding: '1.75rem', borderRadius: '14px', maxWidth: '440px', color: '#FFF' }}>
            <h4>Delete Corporate Testimonial?</h4>
            <p style={{ color: '#CBD5E1', fontSize: '0.85rem' }}>
              Are you sure you want to delete the testimonial from <strong>{deletingTestimonial.name}</strong> ({deletingTestimonial.company})? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button onClick={() => setDeletingTestimonial(null)} className="btn btn-secondary">Cancel</button>
              <button onClick={handleConfirmDeleteTestimonial} className="btn btn-primary" style={{ background: '#DC2626' }}>Delete Testimonial</button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: ADD / EDIT RANKING RECORD (ADMIN ONLY)
         ==================================================== */}
      {showRankingModal && (
        <AdminModal
          open={showRankingModal}
          onClose={() => setShowRankingModal(false)}
          title="Add Ranking Record"
          isEdit={!!editingRanking}
          editTitle="Edit Ranking Record"
          onSubmit={handleSaveRankingSubmit}
          error={rankingError}
          submitting={rankingSaving}
          submittingLabel="Saving Ranking..."
          submitLabel={editingRanking ? 'Update Ranking' : 'Save Ranking'}
        >
          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Ranking Agency *</label>
              <input
                type="text"
                required
                placeholder="e.g. NIRF, QS World, Times Higher Education, ARWU"
                value={rankingAgency}
                onChange={(e) => setRankingAgency(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Year</label>
              <input
                type="text"
                placeholder="e.g. 2024, 2023"
                value={rankingYear}
                onChange={(e) => setRankingYear(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Rank / Position / Score *</label>
              <input
                type="text"
                required
                placeholder="e.g. #8, #11, 101-125, Top 200"
                value={rankingValue}
                onChange={(e) => setRankingValue(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Scope *</label>
              <select
                value={rankingScope}
                onChange={(e) => setRankingScope(e.target.value)}
                className={modalStyles.select}
              >
                <option value="National">National (India)</option>
                <option value="International">International (Global / World)</option>
              </select>
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Category / Discipline *</label>
            <input
              type="text"
              required
              placeholder="e.g. University, Engineering, Research, Computer Science, Overall"
              value={rankingCategory}
              onChange={(e) => setRankingCategory(e.target.value)}
              className={modalStyles.input}
            />
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Official Description / Detail</label>
            <textarea
              placeholder="e.g. Ranked 8th in University category by National Institutional Ranking Framework (NIRF)..."
              value={rankingDesc}
              onChange={(e) => setRankingDesc(e.target.value)}
              className={modalStyles.textarea}
              style={{ minHeight: '70px' }}
            />
          </div>
        </AdminModal>
      )}

      {/* Delete Ranking Confirmation */}
      {deletingRanking && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 10001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#0F2252', padding: '1.75rem', borderRadius: '14px', maxWidth: '440px', color: '#FFF' }}>
            <h4>Delete Ranking Record?</h4>
            <p style={{ color: '#CBD5E1', fontSize: '0.85rem' }}>
              Are you sure you want to delete <strong>{deletingRanking.agency} ({deletingRanking.rank})</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button onClick={() => setDeletingRanking(null)} className="btn btn-secondary">Cancel</button>
              <button onClick={handleConfirmDeleteRanking} className="btn btn-primary" style={{ background: '#DC2626' }}>Delete Record</button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: EDIT NAAC ACCREDITATION (ADMIN ONLY)
         ==================================================== */}
      {showNaacModal && (
        <AdminModal
          open={showNaacModal}
          onClose={() => setShowNaacModal(false)}
          title="Edit NAAC Accreditation"
          isEdit={true}
          editTitle="Edit Featured NAAC Accreditation"
          onSubmit={handleSaveNaacSubmit}
          error={naacError}
          submitting={naacSaving}
          submittingLabel="Saving NAAC Data..."
          submitLabel="Update NAAC Accreditation"
        >
          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Agency Code</label>
              <input
                type="text"
                required
                value={naacAgency}
                onChange={(e) => setNaacAgency(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Full Institutional Body</label>
              <input
                type="text"
                required
                value={naacFullName}
                onChange={(e) => setNaacFullName(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.row2}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Grade Awarded *</label>
              <input
                type="text"
                required
                placeholder="e.g. A++"
                value={naacGrade}
                onChange={(e) => setNaacGrade(e.target.value)}
                className={modalStyles.input}
              />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Accreditation Score (CGPA) *</label>
              <input
                type="text"
                required
                placeholder="e.g. 3.66 CGPA out of 4"
                value={naacScore}
                onChange={(e) => setNaacScore(e.target.value)}
                className={modalStyles.input}
              />
            </div>
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Assessment Cycle & Year *</label>
            <input
              type="text"
              required
              placeholder="e.g. 4th Cycle in 2021"
              value={naacCycle}
              onChange={(e) => setNaacCycle(e.target.value)}
              className={modalStyles.input}
            />
          </div>

          <div className={modalStyles.field}>
            <label className={modalStyles.label}>Institutional Accreditation Description</label>
            <textarea
              required
              placeholder="Description of the NAAC accreditation..."
              value={naacDesc}
              onChange={(e) => setNaacDesc(e.target.value)}
              className={modalStyles.textarea}
              style={{ minHeight: '80px' }}
            />
          </div>
        </AdminModal>
      )}
    </div>
  );
}
