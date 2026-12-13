import { COURSE_DOMAINS } from '../services/courseService';
import DomainCourseCatalog from '../components/DomainCourseCatalog';

export default function Personality() {
  return (
    <DomainCourseCatalog
      domain={COURSE_DOMAINS.LEADERSHIP}
      sectionLabel="Learning Domain • Leadership & Personality"
      title="Leadership & Personality Development"
      subtitle="Transformational leadership, high-impact executive presence, corporate communication, stress mitigation, and emotional intelligence programs designed for organizational success."
      searchPlaceholder="Search Leadership courses by title, ID, or keywords..."
      countNoun="Leadership Courses"
    />
  );
}
