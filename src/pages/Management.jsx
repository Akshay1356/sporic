import { COURSE_DOMAINS } from '../services/courseService';
import DomainCourseCatalog from '../components/DomainCourseCatalog';

export default function Management() {
  return (
    <DomainCourseCatalog
      domain={COURSE_DOMAINS.MANAGEMENT}
      sectionLabel="Learning Domain • Management"
      title="Management Programs"
      subtitle="Empowering executives and technical leaders with strategic management, agile operations, corporate finance, digital supply chain, and data-driven business modeling."
      searchPlaceholder="Search Management courses by title, ID, or keywords..."
      countNoun="Management Courses"
    />
  );
}
