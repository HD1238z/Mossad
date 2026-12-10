export type Subject =
  | 'كيمياء'
  | 'فيزياء'
  | 'أحياء'
  | 'عربي'
  | 'إنجليزي'
  | 'رياضيات';

export type StudyTrack = 'science' | 'math';

export type TabId =
  | 'quiz'
  | 'keys'
  | 'laws'
  | 'math'
  | 'pastExams'
  | 'tutor'
  | 'planner'
  | 'log'
  | 'progress'
  | 'days';

export type LessonStatus = 'pending' | 'done' | 'backlog';

export interface DailyGoal {
  id: number;
  subject: Subject;
  text: string;
  done: boolean;
  date: string;
}

export interface LessonLawItem {
  name: string;
  formula: string;
  variables: string;
  whenUsed: string;
  ratiosAndTricks: string;
}

export interface LessonLawsResult {
  id: number;
  subject: string;
  lesson: string;
  summary: string;
  laws: LessonLawItem[];
  conversionsAndNotes: string[];
  mindMap: {
    center: string;
    branches: Array<{ title: string; subnodes: string[] }>;
  };
  visualDiagram?: {
    title: string;
    kind: 'flow' | 'comparison' | 'cycle' | 'relation';
    caption: string;
    nodes: Array<{ label: string; detail: string }>;
  };
}

export interface LessonKeyItem {
  title: string;
  whenToUse: string;
  steps: string;
  trap: string;
}

export interface MindMapBranch {
  title: string;
  subnodes: string[];
}

export interface LessonMindMap {
  center: string;
  branches: MindMapBranch[];
}

export type VisualDiagramKind = 'flow' | 'comparison' | 'cycle' | 'relation';

export interface VisualDiagram {
  title: string;
  kind: VisualDiagramKind;
  caption: string;
  nodes: Array<{
    label: string;
    detail: string;
  }>;
}

export interface LessonKeysResult {
  id: number;
  subject: string;
  lesson: string;
  overview: string;
  keys: LessonKeyItem[];
  formulas: string[];
  quickChecklist: string[];
  mindMap?: LessonMindMap;
  visualDiagrams?: VisualDiagram[];
}

export interface QuizQuestion {
  q: string;
  ideal: string;
}

export interface GradeResult {
  ok: boolean;
  type: string;
  note: string;
  rule: string;
}

export interface LoggedError {
  id: number;
  subj: string;
  lesson: string;
  q: string;
  mine: string;
  type: string;
  rule: string;
}

export interface ImageAttachment {
  mimeType: string;
  data: string;
  name?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: ImageAttachment[];
}

export interface AppStorageState {
  days: number[];
  errs: LoggedError[];
}

export interface FixedCommitment {
  id: number;
  title: string;
  startTime: string;
  endTime: string;
}

export type PlannedTaskType = 'study' | 'practice' | 'review';
export type TaskPriority = 'high' | 'medium' | 'low';
export type StudyRhythm = 'pomodoro_50' | 'deep_90' | 'short_25';
export type PeakFocus = 'morning' | 'afternoon' | 'night';

export interface PlannedLessonTask {
  id: number;
  subject: Subject | 'عام';
  lesson: string;
  taskType: PlannedTaskType;
  durationMin: number;
  priority: TaskPriority;
}

export type ScheduleBlockKind =
  | 'study'
  | 'practice'
  | 'review'
  | 'commitment'
  | 'break';

export interface ScheduleBlock {
  id: string;
  startTime: string;
  endTime: string;
  durationMin: number;
  kind: ScheduleBlockKind;
  title: string;
  subject?: string;
  lesson?: string;
  tip?: string;
  done: boolean;
}

export interface StudySchedulePlan {
  generatedAt: string;
  mode: 'ai' | 'local';
  summary: string;
  tips: string[];
  blocks: ScheduleBlock[];
}

export interface PlannerState {
  wakeTime: string;
  sleepTime: string;
  dailyActivityText: string;
  rhythm: StudyRhythm;
  peakFocus: PeakFocus;
  commitments: FixedCommitment[];
  tasks: PlannedLessonTask[];
  schedule: StudySchedulePlan | null;
}

export interface PastExamIdea {
  id: string;
  title: string;
  years: string[];
  ideaPattern: string;
  solutionKey: string;
  trap: string;
  sampleQuestion: string;
  sampleAnswer: string;
  isAiGenerated?: boolean;
}

