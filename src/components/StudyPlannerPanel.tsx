import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  Check,
  Clock,
  Download,
  KeyRound,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { CURRICULUM } from '../data/curriculum';
import { callAiJson, formatAiErrorArabic, SYS_PROMPT } from '../lib/ai';
import {
  buildLocalStudySchedule,
  formatMinutesToHHMM,
  formatTimeArabic,
  loadPlannerState,
  parseTimeToMinutes,
  savePlannerState,
} from '../lib/plannerStorage';
import {
  getSubjectsForTrack,
  isSubjectAllowedForTrack,
  loadProgressState,
  TRACK_LABELS,
} from '../lib/progressStorage';
import type {
  FixedCommitment,
  PeakFocus,
  PlannedLessonTask,
  PlannedTaskType,
  PlannerState,
  ScheduleBlock,
  ScheduleBlockKind,
  StudyRhythm,
  StudySchedulePlan,
  StudyTrack,
  Subject,
  TaskPriority,
} from '../types';
import { CurriculumPicker } from './CurriculumPicker';

interface StudyPlannerPanelProps {
  track: StudyTrack;
  onStartQuizForLesson: (subject: string, lesson: string) => void;
  onOpenKeys: (subject: string, lesson: string) => void;
  onOpenLaws: (subject: string, lesson: string) => void;
}

const RHYTHM_LABELS: Record<StudyRhythm, string> = {
  pomodoro_50: '50 دقيقة مذاكرة + 10 دقائق راحة',
  deep_90: '90 دقيقة تركيز عميق + 15 دقيقة راحة',
  short_25: '25 دقيقة + 5 دقائق راحة (بومودورو سريع)',
};

const PEAK_LABELS: Record<PeakFocus, string> = {
  morning: 'الصبح بدري',
  afternoon: 'بعد الظهر / العصر',
  night: 'بالليل',
};

const TASK_TYPE_LABELS: Record<PlannedTaskType, string> = {
  study: 'مذاكرة درس',
  practice: 'حل أسئلة وتدريبات',
  review: 'مراجعة وحفظ',
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'أولوية عالية',
  medium: 'متوسطة',
  low: 'عادية',
};

const KIND_LABELS: Record<ScheduleBlockKind, string> = {
  study: 'مذاكرة',
  practice: 'حل أسئلة',
  review: 'مراجعة',
  commitment: 'نشاط والتزام يومي',
  break: 'استراحة',
};

interface AiScheduleResponse {
  summary?: string;
  tips?: string[];
  blocks?: Array<{
    startTime?: string;
    endTime?: string;
    durationMin?: number;
    kind?: string;
    title?: string;
    subject?: string;
    lesson?: string;
    tip?: string;
  }>;
}

function normalizeTimeString(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeBlockKind(raw: unknown): ScheduleBlockKind {
  if (
    raw === 'study' ||
    raw === 'practice' ||
    raw === 'review' ||
    raw === 'commitment' ||
    raw === 'break'
  ) {
    return raw;
  }
  return 'study';
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function StudyPlannerPanel({
  track,
  onStartQuizForLesson,
  onOpenKeys,
  onOpenLaws,
}: StudyPlannerPanelProps) {
  const allowedSubjects = useMemo(() => getSubjectsForTrack(track), [track]);
  const subjectOptions: Array<Subject | 'عام'> = useMemo(
    () => [...allowedSubjects, 'عام'],
    [allowedSubjects],
  );
  const [state, setState] = useState<PlannerState>(() => loadPlannerState());

  // Commitment form state
  const [commitTitle, setCommitTitle] = useState('');
  const [commitStart, setCommitStart] = useState('16:00');
  const [commitEnd, setCommitEnd] = useState('18:00');

  // Task/lesson form state
  const [taskSubject, setTaskSubject] = useState<Subject | 'عام'>('فيزياء');
  const [taskLesson, setTaskLesson] = useState('');
  const [taskType, setTaskType] = useState<PlannedTaskType>('study');
  const [taskDuration, setTaskDuration] = useState<number>(60);
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('high');

  useEffect(() => {
    if (taskSubject !== 'عام' && !allowedSubjects.includes(taskSubject)) {
      setTaskSubject(allowedSubjects[0] ?? 'فيزياء');
      setTaskLesson('');
    }
  }, [track, allowedSubjects, taskSubject]);

  // Schedule generation & filtering state
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [blockFilter, setBlockFilter] = useState<'all' | 'remaining' | 'study'>('all');

  // Focus timer state
  const [activeTimerBlockId, setActiveTimerBlockId] = useState<string | null>(null);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  const lessonInputRef = useRef<HTMLInputElement>(null);

  const updateState = (updater: (prev: PlannerState) => PlannerState) => {
    setState((prev) => {
      const next = updater(prev);
      savePlannerState(next);
      return next;
    });
  };

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  const handleAddCommitment = (
    preset?: { title: string; startTime: string; endTime: string },
  ) => {
    const title = (preset?.title ?? commitTitle).trim();
    const startTime = preset?.startTime ?? commitStart;
    const endTime = preset?.endTime ?? commitEnd;
    if (!title || !startTime || !endTime) return;

    const newItem: FixedCommitment = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      title,
      startTime,
      endTime,
    };

    updateState((prev) => ({
      ...prev,
      commitments: [...prev.commitments, newItem],
    }));

    if (!preset) {
      setCommitTitle('');
    }
  };

  const handleDeleteCommitment = (id: number) => {
    updateState((prev) => ({
      ...prev,
      commitments: prev.commitments.filter((c) => c.id !== id),
    }));
  };

  const handleAddTask = () => {
    const lesson = taskLesson.trim();
    if (!lesson) {
      lessonInputRef.current?.focus();
      return;
    }

    const newTask: PlannedLessonTask = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      subject: taskSubject,
      lesson,
      taskType,
      durationMin: taskDuration,
      priority: taskPriority,
    };

    updateState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, newTask],
    }));

    setTaskLesson('');
    setImportNotice(null);
  };

  const handleDeleteTask = (id: number) => {
    updateState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  };

  const handleImportFromProgress = () => {
    const progress = loadProgressState();
    const existingKeys = new Set(
      state.tasks.map((t) => `${t.subject}::${t.lesson.trim()}`),
    );
    const imported: PlannedLessonTask[] = [];
    let counter = 0;

    // 1. Import today's undone daily goals for active track
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    for (const goal of progress.dailyGoals) {
      if (
        goal.date === todayKey &&
        !goal.done &&
        allowedSubjects.includes(goal.subject)
      ) {
        const key = `${goal.subject}::${goal.text.trim()}`;
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          imported.push({
            id: Date.now() + counter++,
            subject: goal.subject,
            lesson: goal.text.trim(),
            taskType: 'study',
            durationMin: 60,
            priority: 'high',
          });
        }
      }
    }

    // 2. Import up to 4 backlog lessons across active track curriculum
    let backlogAdded = 0;
    for (const subj of allowedSubjects) {
      if (backlogAdded >= 4) break;
      const groups = CURRICULUM[subj];
      for (const group of groups) {
        if (backlogAdded >= 4) break;
        for (const lesson of group.lessons) {
          if (backlogAdded >= 4) break;
          const status = progress.lessonStatuses[`${subj}::${lesson}`];
          if (status === 'backlog') {
            const key = `${subj}::${lesson}`;
            if (!existingKeys.has(key)) {
              existingKeys.add(key);
              imported.push({
                id: Date.now() + 100 + counter++,
                subject: subj,
                lesson,
                taskType: 'review',
                durationMin: 60,
                priority: 'high',
              });
              backlogAdded += 1;
            }
          }
        }
      }
    }

    if (imported.length === 0) {
      setImportNotice('مفيش أهداف يومية غير منجزة أو تراكمات جديدة في «إنجاز المنهج».');
      return;
    }

    updateState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, ...imported],
    }));
    setImportNotice(`تم استيراد ${imported.length} مهمة/درس من «إنجاز المنهج».`);
  };

  const handleGenerateLocal = () => {
    setAiError(null);
    const plan = buildLocalStudySchedule(state);
    updateState((prev) => ({
      ...prev,
      schedule: plan,
    }));
    setActiveTimerBlockId(null);
    setTimerRunning(false);
  };

  const handleGenerateAi = async () => {
    if (state.tasks.length === 0 && !state.dailyActivityText.trim()) {
      setAiError('اكتب نشاط يومك أو أضف درس واحد على الأقل عشان أنظم لك الجدول.');
      return;
    }

    setGeneratingAi(true);
    setAiError(null);

    const commitmentsText =
      state.commitments.length > 0
        ? state.commitments
            .map((c) => `- ${c.title}: من ${c.startTime} إلى ${c.endTime}`)
            .join('\n')
        : 'لا توجد التزامات رقمية مضافة.';

    const tasksText =
      state.tasks.length > 0
        ? state.tasks
            .map(
              (t, idx) =>
                `${idx + 1}. المادة: ${t.subject} | الدرس/المهمة: ${t.lesson} | النوع: ${TASK_TYPE_LABELS[t.taskType]} | المدة المقدرة: ${t.durationMin} دقيقة | الأولوية: ${PRIORITY_LABELS[t.priority]}`,
            )
            .join('\n')
        : 'لم يحدد الطالب دروساً منفصلة، اعتمد على ما ذكره في نشاط اليوم واقترح تقسيم عملي.';

    const prompt = `${SYS_PROMPT}
انت خبير تنظيم وقت وجداول مذاكرة لطلاب الصف الثالث الثانوي المصري (شعبة ${TRACK_LABELS[track]} — المنهج المطور 2026-2027). المواد المقررة على الطالب فقط هي: ${allowedSubjects.join('، ')}.
عايزين ننظم جدول يومي عملي وواقعي للطالب بناءً على البيانات دي:
- وقت الصحيان: ${state.wakeTime}
- وقت النوم: ${state.sleepTime}
- نظام الجلسات المفضل: ${RHYTHM_LABELS[state.rhythm]}
- وقت ذروة التركيز: ${PEAK_LABELS[state.peakFocus]}
- نشاط اليوم والملاحظات الحرة من الطالب:
${state.dailyActivityText.trim() || 'لم يكتب نصاً إضافياً.'}
- الالتزامات الثابتة بمواعيد:
${commitmentsText}
- الدروس والمهام اللي عليه النهارده:
${tasksText}

قواعد مهمة للجدول:
1. احترم كل مواعيد الطالب والتزاماته المكتوبة سواء في القائمة أو في النص الحر، ومتحطش مذاكرة فوق وقت درس أو غداء أو نوم.
2. قسّم الدروس الطويلة لفترات تركيز مناسبة لنظام الجلسات مع استراحات قصيرة (5-15 دقيقة) بينهم.
3. بدّل بين المواد العلمية التقيلة (${track === 'science' ? 'فيزياء/كيمياء/أحياء' : 'فيزياء/كيمياء/رياضيات'}) والمواد اللفظية أو المراجعة عشان الطالب ما يزهقش.
4. رتب الجدول زمنياً من الصحيان لحد النوم بصيغة 24 ساعة HH:MM.
5. لو مهمة مرتبطة بدرس من المهام اللي الطالب كتبها، اكتب في الحقل "subject" اسم المادة بالضبط وفي الحقل "lesson" اسم الدرس بالضبط.

رد بـ JSON فقط بدون أي نص أو ماركداون خارجي:
{
  "summary": "ملخص عملي في سطرين لخطة اليوم",
  "tips": ["نصيحة عملية 1", "نصيحة عملية 2", "نصيحة عملية 3"],
  "blocks": [
    {
      "startTime": "08:00",
      "endTime": "08:50",
      "durationMin": 50,
      "kind": "study" | "practice" | "review" | "commitment" | "break",
      "title": "عنوان الفقرة واضح ومختصر",
      "subject": "اسم المادة أو فارغ للراحات والالتزامات",
      "lesson": "اسم الدرس لو مذاكرة أو حل أو مراجعة",
      "tip": "توجيه عملي مختصر للفقرة دي"
    }
  ]
}`;

    try {
      const res = await callAiJson<AiScheduleResponse>(prompt);
      if (!res || !Array.isArray(res.blocks) || res.blocks.length === 0) {
        throw new Error('لم يرجع النموذج جدولاً صالحاً');
      }

      const normalizedBlocks: ScheduleBlock[] = res.blocks.map((b, idx) => {
        const startTime = normalizeTimeString(b.startTime, '08:00');
        const fallbackEnd = formatMinutesToHHMM(parseTimeToMinutes(startTime) + 45);
        const endTime = normalizeTimeString(b.endTime, fallbackEnd);
        let durationMin =
          typeof b.durationMin === 'number' && b.durationMin > 0
            ? Math.round(b.durationMin)
            : parseTimeToMinutes(endTime) - parseTimeToMinutes(startTime);
        if (durationMin <= 0) durationMin += 1440;
        if (durationMin <= 0 || durationMin > 720) durationMin = 45;

        return {
          id: `ai-blk-${Date.now()}-${idx}`,
          startTime,
          endTime,
          durationMin,
          kind: normalizeBlockKind(b.kind),
          title: (b.title || 'فقرة في الجدول').trim(),
          subject: typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : undefined,
          lesson: typeof b.lesson === 'string' && b.lesson.trim() ? b.lesson.trim() : undefined,
          tip: typeof b.tip === 'string' && b.tip.trim() ? b.tip.trim() : undefined,
          done: false,
        };
      });

      const plan: StudySchedulePlan = {
        generatedAt: new Date().toISOString(),
        mode: 'ai',
        summary:
          typeof res.summary === 'string' && res.summary.trim()
            ? res.summary.trim()
            : 'تم تنظيم جدولك اليومي بناءً على نشاطك ودروسك.',
        tips: Array.isArray(res.tips)
          ? res.tips.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          : [],
        blocks: normalizedBlocks,
      };

      updateState((prev) => ({
        ...prev,
        schedule: plan,
      }));
      setActiveTimerBlockId(null);
      setTimerRunning(false);
    } catch (err: unknown) {
      setAiError(
        formatAiErrorArabic(
          err,
          'تعذّر تنظيم الجدول بالذكاء الاصطناعي. جرّب تاني أو استخدم التنظيم التلقائي الفوري.',
        ),
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleToggleBlockDone = (blockId: string) => {
    updateState((prev) => {
      if (!prev.schedule) return prev;
      return {
        ...prev,
        schedule: {
          ...prev.schedule,
          blocks: prev.schedule.blocks.map((b) =>
            b.id === blockId ? { ...b, done: !b.done } : b,
          ),
        },
      };
    });
  };

  const handleDeleteBlock = (blockId: string) => {
    if (activeTimerBlockId === blockId) {
      setActiveTimerBlockId(null);
      setTimerRunning(false);
    }
    updateState((prev) => {
      if (!prev.schedule) return prev;
      return {
        ...prev,
        schedule: {
          ...prev.schedule,
          blocks: prev.schedule.blocks.filter((b) => b.id !== blockId),
        },
      };
    });
  };

  const handleStartBlockTimer = (block: ScheduleBlock) => {
    setActiveTimerBlockId(block.id);
    setTimerSecondsLeft(Math.max(60, block.durationMin * 60));
    setTimerRunning(true);
  };

  const handleFinishTimerAndMarkDone = () => {
    if (!activeTimerBlockId) return;
    updateState((prev) => {
      if (!prev.schedule) return prev;
      return {
        ...prev,
        schedule: {
          ...prev.schedule,
          blocks: prev.schedule.blocks.map((b) =>
            b.id === activeTimerBlockId ? { ...b, done: true } : b,
          ),
        },
      };
    });
    setTimerRunning(false);
    setActiveTimerBlockId(null);
  };

  const scheduleStats = useMemo(() => {
    const blocks = state.schedule?.blocks ?? [];
    const studyBlocks = blocks.filter(
      (b) => b.kind === 'study' || b.kind === 'practice' || b.kind === 'review',
    );
    const doneStudyBlocks = studyBlocks.filter((b) => b.done);
    const totalStudyMin = studyBlocks.reduce((acc, b) => acc + b.durationMin, 0);
    const doneStudyMin = doneStudyBlocks.reduce((acc, b) => acc + b.durationMin, 0);
    const percent =
      studyBlocks.length > 0
        ? Math.round((doneStudyBlocks.length / studyBlocks.length) * 100)
        : 0;
    return {
      totalBlocks: blocks.length,
      studyCount: studyBlocks.length,
      doneStudyCount: doneStudyBlocks.length,
      totalStudyHours: Math.round((totalStudyMin / 60) * 10) / 10,
      doneStudyHours: Math.round((doneStudyMin / 60) * 10) / 10,
      percent,
    };
  }, [state.schedule]);

  const visibleBlocks = useMemo(() => {
    const blocks = state.schedule?.blocks ?? [];
    if (blockFilter === 'remaining') return blocks.filter((b) => !b.done);
    if (blockFilter === 'study') {
      return blocks.filter(
        (b) => b.kind === 'study' || b.kind === 'practice' || b.kind === 'review',
      );
    }
    return blocks;
  }, [state.schedule, blockFilter]);

  const activeTimerBlock = useMemo(
    () =>
      state.schedule?.blocks.find((b) => b.id === activeTimerBlockId) ?? null,
    [state.schedule, activeTimerBlockId],
  );

  const isCurriculumSubject = (subj?: string): subj is Subject =>
    Boolean(
      subj &&
        allowedSubjects.includes(subj as Subject) &&
        isSubjectAllowedForTrack(subj, track),
    );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input & Setup Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Card 1: Daily Routine & Preferences */}
          <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                1. نشاط يومك ووقتك المتاح
              </h2>
              <p className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
                حدد مواعيد نومك ونشاطك اليومي عشان الجدول يناسب يومك الحقيقي.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="wake-time"
                  className="block text-xs font-medium text-[#625f8c] dark:text-[#a3a0cf] mb-1.5"
                >
                  وقت الصحيان
                </label>
                <input
                  id="wake-time"
                  type="time"
                  value={state.wakeTime}
                  onChange={(e) =>
                    updateState((prev) => ({ ...prev, wakeTime: e.target.value }))
                  }
                  className="w-full min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-sm text-[#1b1840] dark:text-[#ecebff] font-mono-tabular focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
                />
              </div>

              <div>
                <label
                  htmlFor="sleep-time"
                  className="block text-xs font-medium text-[#625f8c] dark:text-[#a3a0cf] mb-1.5"
                >
                  وقت النوم
                </label>
                <input
                  id="sleep-time"
                  type="time"
                  value={state.sleepTime}
                  onChange={(e) =>
                    updateState((prev) => ({ ...prev, sleepTime: e.target.value }))
                  }
                  className="w-full min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-sm text-[#1b1840] dark:text-[#ecebff] font-mono-tabular focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="study-rhythm"
                  className="block text-xs font-medium text-[#625f8c] dark:text-[#a3a0cf] mb-1.5"
                >
                  نظام جلسات المذاكرة
                </label>
                <select
                  id="study-rhythm"
                  value={state.rhythm}
                  onChange={(e) =>
                    updateState((prev) => ({
                      ...prev,
                      rhythm: e.target.value as StudyRhythm,
                    }))
                  }
                  className="w-full min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff]"
                >
                  {Object.entries(RHYTHM_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="peak-focus"
                  className="block text-xs font-medium text-[#625f8c] dark:text-[#a3a0cf] mb-1.5"
                >
                  أعلى وقت تركيز عندك
                </label>
                <select
                  id="peak-focus"
                  value={state.peakFocus}
                  onChange={(e) =>
                    updateState((prev) => ({
                      ...prev,
                      peakFocus: e.target.value as PeakFocus,
                    }))
                  }
                  className="w-full min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff]"
                >
                  {Object.entries(PEAK_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="daily-activity-text"
                className="block text-xs font-medium text-[#625f8c] dark:text-[#a3a0cf] mb-1.5"
              >
                اكتب نشاط يومك بالتفصيل (مواعيد دروسك، مشاويرك، راحتك)
              </label>
              <textarea
                id="daily-activity-text"
                rows={3}
                value={state.dailyActivityText}
                onChange={(e) =>
                  updateState((prev) => ({
                    ...prev,
                    dailyActivityText: e.target.value,
                  }))
                }
                placeholder="مثال: عندي درس فيزياء من 4 لـ 6 العصر، بتغدى الساعة 2:30، وبصلي الفروض في وقتها، وعايز ساعة راحة بالليل."
                className="w-full rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2.5 text-sm text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              />
            </div>

            {/* Structured Fixed Commitments */}
            <div className="pt-3 border-t border-[#dcd9f2] dark:border-[#2d2a5c] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1b1840] dark:text-[#ecebff]">
                  التزامات بمواعيد محددة (اختياري)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleAddCommitment({
                        title: 'درس سنتر / أونلاين',
                        startTime: '16:00',
                        endTime: '18:00',
                      })
                    }
                    className="min-h-[30px] px-2 py-1 rounded-md border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] cursor-pointer whitespace-nowrap"
                  >
                    + درس 4-6 م
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAddCommitment({
                        title: 'غداء واستراحة',
                        startTime: '14:00',
                        endTime: '15:00',
                      })
                    }
                    className="min-h-[30px] px-2 py-1 rounded-md border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] cursor-pointer whitespace-nowrap"
                  >
                    + غداء 2-3 م
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={commitTitle}
                  onChange={(e) => setCommitTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCommitment();
                  }}
                  placeholder="اسم الالتزام (مثلاً: درس كيمياء)"
                  aria-label="اسم الالتزام الثابت"
                  className="sm:col-span-5 min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2.5 py-1.5 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf]"
                />
                <input
                  type="time"
                  value={commitStart}
                  onChange={(e) => setCommitStart(e.target.value)}
                  aria-label="بداية الالتزام"
                  className="sm:col-span-3 min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2 py-1.5 text-xs text-[#1b1840] dark:text-[#ecebff] font-mono-tabular"
                />
                <input
                  type="time"
                  value={commitEnd}
                  onChange={(e) => setCommitEnd(e.target.value)}
                  aria-label="نهاية الالتزام"
                  className="sm:col-span-3 min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2 py-1.5 text-xs text-[#1b1840] dark:text-[#ecebff] font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={() => handleAddCommitment()}
                  aria-label="إضافة الالتزام"
                  className="sm:col-span-1 min-h-[40px] rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] flex items-center justify-center cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {state.commitments.length > 0 && (
                <div className="divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c] border-t border-[#dcd9f2] dark:border-[#2d2a5c]">
                  {state.commitments.map((c) => (
                    <div
                      key={c.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs sm:text-sm"
                    >
                      <div className="text-[#1b1840] dark:text-[#ecebff] min-w-0">
                        <span className="font-medium">{c.title}</span>
                        <span className="mx-2 text-[#625f8c] dark:text-[#a3a0cf]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                          {formatTimeArabic(c.startTime)} – {formatTimeArabic(c.endTime)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCommitment(c.id)}
                        aria-label={`حذف ${c.title}`}
                        className="p-1.5 text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#c23a5a] dark:hover:text-[#ff7a97] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Lessons & Tasks Due */}
          <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                  2. الدروس والمهام اللي عليك
                </h2>
                <p className="text-xs text-[#625f8c] dark:text-[#a3a0cf] mt-0.5">
                  أضف كل درس أو واجب أو مراجعة عايز تخلصها النهارده.
                </p>
              </div>

              <button
                type="button"
                onClick={handleImportFromProgress}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs font-medium text-[#4b3fe0] dark:text-[#8c82ff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>استيراد من إنجاز المنهج</span>
              </button>
            </div>

            {importNotice && (
              <p className="text-xs text-[#4b3fe0] dark:text-[#8c82ff] font-medium">
                {importNotice}
              </p>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label
                    htmlFor="task-subject"
                    className="block text-xs text-[#625f8c] dark:text-[#a3a0cf] mb-1"
                  >
                    المادة
                  </label>
                  <select
                    id="task-subject"
                    value={taskSubject}
                    onChange={(e) =>
                      setTaskSubject(e.target.value as Subject | 'عام')
                    }
                    className="w-full min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2.5 py-1.5 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff]"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-type"
                    className="block text-xs text-[#625f8c] dark:text-[#a3a0cf] mb-1"
                  >
                    النوع
                  </label>
                  <select
                    id="task-type"
                    value={taskType}
                    onChange={(e) =>
                      setTaskType(e.target.value as PlannedTaskType)
                    }
                    className="w-full min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2.5 py-1.5 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff]"
                  >
                    {Object.entries(TASK_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-duration"
                    className="block text-xs text-[#625f8c] dark:text-[#a3a0cf] mb-1"
                  >
                    المدة المتوقعة
                  </label>
                  <select
                    id="task-duration"
                    value={taskDuration}
                    onChange={(e) => setTaskDuration(Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2.5 py-1.5 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff] tabular-nums"
                  >
                    <option value={30}>30 دقيقة</option>
                    <option value={45}>45 دقيقة</option>
                    <option value={60}>ساعة (60 د)</option>
                    <option value={90}>ساعة ونص (90 د)</option>
                    <option value={120}>ساعتين (120 د)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-priority"
                    className="block text-xs text-[#625f8c] dark:text-[#a3a0cf] mb-1"
                  >
                    الأولوية
                  </label>
                  <select
                    id="task-priority"
                    value={taskPriority}
                    onChange={(e) =>
                      setTaskPriority(e.target.value as TaskPriority)
                    }
                    className="w-full min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2.5 py-1.5 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff]"
                  >
                    {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  ref={lessonInputRef}
                  type="text"
                  value={taskLesson}
                  onChange={(e) => setTaskLesson(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTask();
                  }}
                  placeholder="اسم الدرس أو المهمة (مثلاً: قانونا كيرشوف + حل 20 سؤال)"
                  aria-label="اسم الدرس أو المهمة"
                  className="flex-1 min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-sm text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
                />
                <button
                  type="button"
                  onClick={handleAddTask}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>أضف</span>
                </button>
              </div>

              {taskSubject !== 'عام' && (
                <CurriculumPicker
                  subject={taskSubject}
                  currentLesson={taskLesson}
                  onSelectLesson={(lesson) => setTaskLesson(lesson)}
                />
              )}
            </div>

            {/* Added Tasks List */}
            {state.tasks.length > 0 && (
              <div className="pt-2 border-t border-[#dcd9f2] dark:border-[#2d2a5c] divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
                {state.tasks.map((task) => (
                  <div
                    key={task.id}
                    className="py-2.5 flex items-start justify-between gap-2.5"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-sm font-medium text-[#1b1840] dark:text-[#ecebff] break-words">
                        {task.lesson}
                      </div>
                      <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                        <span>{task.subject}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{TASK_TYPE_LABELS[task.taskType]}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{task.durationMin} دقيقة</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={
                            task.priority === 'high'
                              ? 'text-[#c23a5a] dark:text-[#ff7a97] font-medium'
                              : ''
                          }
                        >
                          {PRIORITY_LABELS[task.priority]}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      aria-label={`حذف ${task.lesson}`}
                      className="p-1.5 text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#c23a5a] dark:hover:text-[#ff7a97] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-3 border-t border-[#dcd9f2] dark:border-[#2d2a5c] flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => void handleGenerateAi()}
                disabled={generatingAi}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>
                  {generatingAi ? 'بنظم جدولك…' : 'نظّم جدولي بالذكاء الاصطناعي'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleGenerateLocal}
                disabled={state.tasks.length === 0 && state.commitments.length === 0}
                className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff] font-medium text-xs sm:text-sm hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarClock className="w-4 h-4" aria-hidden="true" />
                <span>تنظيم تلقائي فوري</span>
              </button>
            </div>

            {aiError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs sm:text-sm text-[#c23a5a] dark:text-[#ff7a97] font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{aiError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Schedule & Time Management Execution Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Active Focus Timer */}
          {activeTimerBlock && (
            <div className="bg-white dark:bg-[#1a1740] border border-[#4b3fe0] dark:border-[#8c82ff] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#4b3fe0] dark:text-[#8c82ff]">
                  <Timer className="w-4 h-4" aria-hidden="true" />
                  <span>مؤقت الجلسة الحالي</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {timerSecondsLeft === 0
                      ? 'انتهى الوقت!'
                      : timerRunning
                        ? 'شغّال'
                        : 'متوقف مؤقتاً'}
                  </span>
                </div>
                <div className="text-base font-bold text-[#1b1840] dark:text-[#ecebff] truncate">
                  {activeTimerBlock.title}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="text-2xl sm:text-3xl font-bold font-mono-tabular text-[#1b1840] dark:text-[#ecebff]">
                  {formatCountdown(timerSecondsLeft)}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {timerRunning ? (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إيقاف</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>استكمال</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerSecondsLeft(Math.max(60, activeTimerBlock.durationMin * 60));
                    }}
                    aria-label="إعادة ضبط المؤقت"
                    className="min-h-[40px] px-3 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleFinishTimerAndMarkDone}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1f8f6a] dark:bg-[#4fd1a1] text-white dark:text-[#110f2a] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>خلصت الفقرة</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Generated Schedule Card */}
          <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-5">
            {!state.schedule ? (
              <div className="py-10 text-center space-y-3">
                <Clock
                  className="w-9 h-9 mx-auto text-[#4b3fe0] dark:text-[#8c82ff]"
                  aria-hidden="true"
                />
                <div className="space-y-1 max-w-md mx-auto">
                  <h2 className="text-base sm:text-lg font-bold text-[#1b1840] dark:text-[#ecebff]">
                    جدول مذاكرتك العملي هيظهر هنا
                  </h2>
                  <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
                    اكتب نشاط يومك ومواعيدك الثابتة على اليمين، وأضف الدروس اللي عليك النهارده، وبعدها اضغط «نظّم جدولي بالذكاء الاصطناعي» أو «تنظيم تلقائي فوري».
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Header & Progress */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf]">
                        <span>
                          {state.schedule.mode === 'ai'
                            ? 'جدول منظم بالذكاء الاصطناعي'
                            : 'جدول منظم تلقائياً'}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums">
                          {scheduleStats.studyCount} فقرة مذاكرة (
                          {scheduleStats.totalStudyHours} ساعة)
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-[#1b1840] dark:text-[#ecebff]">
                        جدول يومك العملي
                      </h2>
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[#e8e6f8] dark:bg-[#110f2a]">
                      {(
                        [
                          { id: 'all', label: 'كل اليوم' },
                          { id: 'study', label: 'المذاكرة فقط' },
                          { id: 'remaining', label: 'المتبقي' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setBlockFilter(tab.id)}
                          className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                            blockFilter === tab.id
                              ? 'bg-white dark:bg-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                              : 'text-[#625f8c] dark:text-[#a3a0cf]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-sm text-[#1b1840] dark:text-[#ecebff] leading-relaxed">
                    {state.schedule.summary}
                  </p>

                  {/* Day Progress Bar */}
                  <div className="rounded-lg bg-[#f4f3fb] dark:bg-[#110f2a] p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm tabular-nums">
                      <span className="font-semibold text-[#1b1840] dark:text-[#ecebff]">
                        إنجاز جلسات المذاكرة: {scheduleStats.doneStudyCount} من{' '}
                        {scheduleStats.studyCount}
                      </span>
                      <span className="text-[#4b3fe0] dark:text-[#8c82ff] font-bold">
                        {scheduleStats.doneStudyHours} / {scheduleStats.totalStudyHours} ساعة (
                        {scheduleStats.percent}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#dcd9f2] dark:bg-[#2d2a5c] overflow-hidden">
                      <div
                        className="h-full bg-[#1f8f6a] dark:bg-[#4fd1a1] transition-[width] duration-200"
                        style={{ width: `${scheduleStats.percent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Timeline List */}
                <div className="divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c] border-t border-[#dcd9f2] dark:border-[#2d2a5c]">
                  {visibleBlocks.length === 0 ? (
                    <p className="py-6 text-sm text-[#625f8c] dark:text-[#a3a0cf]">
                      مفيش فقرات مطابقة للفلتر ده حالياً.
                    </p>
                  ) : (
                    visibleBlocks.map((block) => {
                      const isStudyLike =
                        block.kind === 'study' ||
                        block.kind === 'practice' ||
                        block.kind === 'review';
                      const canLinkCurriculum =
                        isStudyLike &&
                        isCurriculumSubject(block.subject) &&
                        Boolean(block.lesson);

                      return (
                        <article
                          key={block.id}
                          className={`py-4 space-y-2.5 transition-opacity ${
                            block.done ? 'opacity-70' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => handleToggleBlockDone(block.id)}
                                aria-pressed={block.done}
                                aria-label={`تحديد "${block.title}" كمنجز`}
                                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                  block.done
                                    ? 'bg-[#1f8f6a] dark:bg-[#4fd1a1] border-[#1f8f6a] dark:border-[#4fd1a1] text-white dark:text-[#110f2a]'
                                    : 'border-[#dcd9f2] dark:border-[#2d2a5c] hover:border-[#4b3fe0] dark:hover:border-[#8c82ff]'
                                }`}
                              >
                                {block.done && (
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>

                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                                  <span className="font-semibold text-[#1b1840] dark:text-[#ecebff]">
                                    {formatTimeArabic(block.startTime)} –{' '}
                                    {formatTimeArabic(block.endTime)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{block.durationMin} دقيقة</span>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={
                                      isStudyLike
                                        ? 'font-semibold text-[#4b3fe0] dark:text-[#8c82ff]'
                                        : block.kind === 'commitment'
                                          ? 'font-semibold text-[#1b1840] dark:text-[#ecebff]'
                                          : 'text-[#1f8f6a] dark:text-[#4fd1a1]'
                                    }
                                  >
                                    {KIND_LABELS[block.kind]}
                                  </span>
                                  {block.subject && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{block.subject}</span>
                                    </>
                                  )}
                                  {block.done && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-[#1f8f6a] dark:text-[#4fd1a1] font-semibold">
                                        منجز
                                      </span>
                                    </>
                                  )}
                                </div>

                                <h3
                                  className={`text-sm sm:text-base font-bold ${
                                    block.done
                                      ? 'line-through text-[#625f8c] dark:text-[#a3a0cf]'
                                      : 'text-[#1b1840] dark:text-[#ecebff]'
                                  }`}
                                >
                                  {block.title}
                                </h3>

                                {block.tip && (
                                  <p className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf] leading-relaxed">
                                    {block.tip}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isStudyLike && !block.done && (
                                <button
                                  type="button"
                                  onClick={() => handleStartBlockTimer(block)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs font-medium text-[#4b3fe0] dark:text-[#8c82ff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>ابدأ المؤقت</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDeleteBlock(block.id)}
                                aria-label={`حذف ${block.title}`}
                                className="p-2 text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#c23a5a] dark:hover:text-[#ff7a97] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {canLinkCurriculum && block.subject && block.lesson && (
                            <div className="pr-8 flex flex-wrap items-center gap-3 text-xs font-medium">
                              <button
                                type="button"
                                onClick={() =>
                                  onStartQuizForLesson(block.subject!, block.lesson!)
                                }
                                className="text-[#4b3fe0] dark:text-[#8c82ff] hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>اختبر نفسك في الدرس</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenKeys(block.subject!, block.lesson!)
                                }
                                className="text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>مفاتيح الحل</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenLaws(block.subject!, block.lesson!)
                                }
                                className="text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] hover:underline cursor-pointer"
                              >
                                القوانين
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>

                {/* Practical Tips */}
                {state.schedule.tips.length > 0 && (
                  <div className="pt-4 border-t border-[#dcd9f2] dark:border-[#2d2a5c] space-y-2">
                    <h3 className="text-sm font-bold text-[#1b1840] dark:text-[#ecebff]">
                      نصائح عملية ليومك
                    </h3>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf] list-disc pr-5">
                      {state.schedule.tips.map((tip, i) => (
                        <li key={i} className="leading-relaxed">
                          {tip}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
