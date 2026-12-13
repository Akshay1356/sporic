import { COURSE_DOMAINS } from '../services/courseService';
import DomainCourseCatalog from '../components/DomainCourseCatalog';

export default function Technology() {
  return (
    <DomainCourseCatalog
      domain={COURSE_DOMAINS.TECHNOLOGY}
      sectionLabel="Learning Domain • Technology"
      title="Technology Programs"
      subtitle="Explore our comprehensive portfolio of 60+ cutting-edge technology courses spanning Industry 4.0, Electric Vehicles, AI & Machine Learning, Advanced Manufacturing, and Cloud Architecture."
      searchPlaceholder="Search Technology courses by title, ID, or keywords..."
      countNoun="Technology Courses"
    />
  );
}
