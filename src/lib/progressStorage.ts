import type { DailyGoal, LessonStatus, StudyTrack, Subject } from '../types';

export const PROGRESS_STORAGE_KEY = 'cap1_progress_v1';
export const TRACK_STORAGE_KEY = 'cap1_study_track_v1';

export const ALL_SUBJECTS: Subject[] = [
  'أحياء',
  'فيزياء',
  'كيمياء',
  'رياضيات',
  'عربي',
  'إنجليزي',
];

export const TRACK_LABELS: Record<StudyTrack, string> = {
  science: 'علمي علوم',
  math: 'علمي رياضيات',
};

export function getSubjectsForTrack(track: StudyTrack): Subject[] {
  if (track === 'science') {
    return ALL_SUBJECTS.filter((s) => s !== 'رياضيات');
  }
  return ALL_SUBJECTS.filter((s) => s !== 'أحياء');
}

export function isSubjectAllowedForTrack(
  subjectInput: string,
  track: StudyTrack,
): boolean {
  const normalized = subjectInput.trim();
  if (track === 'science') {
    return ![
      'رياضيات',
      'الرياضيات',
      'رياضيات بحتة',
      'رياضيات تطبيقية',
      'ميكانيكا',
      'جبر',
      'تفاضل',
      'تكامل',
      'استاتيكا',
      'ديناميكا',
    ].includes(normalized);
  }
  return ![
    'أحياء',
    'الأحياء',
    'احياء',
    'الاحياء',
    'أحياء وعلوم الأرض',
    'جيولوجيا',
    'الجيولوجيا',
    'علوم الأرض',
  ].includes(normalized);
}

export function loadStudyTrack(): StudyTrack {
  try {
    const saved = localStorage.getItem(TRACK_STORAGE_KEY);
    if (saved === 'science' || saved === 'math') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'science';
}

export function saveStudyTrack(track: StudyTrack): void {
  try {
    localStorage.setItem(TRACK_STORAGE_KEY, track);
  } catch {
    // Ignore storage errors
  }
}

export interface StoredProgress {
  lessonStatuses: Record<string, LessonStatus>;
  selectedSubject: Subject;
  dailyGoals: DailyGoal[];
}

export function makeLessonKey(subject: Subject, lesson: string): string {
  return `${subject}::${lesson}`;
}

export function loadProgressState(): StoredProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredProgress>;
      return {
        lessonStatuses:
          parsed.lessonStatuses && typeof parsed.lessonStatuses === 'object'
            ? parsed.lessonStatuses
            : {},
        selectedSubject:
          parsed.selectedSubject && ALL_SUBJECTS.includes(parsed.selectedSubject)
            ? parsed.selectedSubject
            : 'أحياء',
        dailyGoals: Array.isArray(parsed.dailyGoals) ? parsed.dailyGoals : [],
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    lessonStatuses: {},
    selectedSubject: 'أحياء',
    dailyGoals: [],
  };
}

export function saveProgressState(state: StoredProgress): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
