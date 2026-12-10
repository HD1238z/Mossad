import type {
  PlannerState,
  PlannedLessonTask,
  ScheduleBlock,
  StudyRhythm,
  StudySchedulePlan,
} from '../types';

export const PLANNER_STORAGE_KEY = 'cap1_planner_v1';

export function createDefaultPlannerState(): PlannerState {
  return {
    wakeTime: '07:00',
    sleepTime: '23:30',
    dailyActivityText: '',
    rhythm: 'pomodoro_50',
    peakFocus: 'morning',
    commitments: [],
    tasks: [],
    schedule: null,
  };
}

export function loadPlannerState(): PlannerState {
  try {
    const raw = localStorage.getItem(PLANNER_STORAGE_KEY);
    if (!raw) return createDefaultPlannerState();
    const parsed = JSON.parse(raw) as Partial<PlannerState> | null;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultPlannerState();
    }
    const defaults = createDefaultPlannerState();
    return {
      wakeTime: typeof parsed.wakeTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.wakeTime) ? parsed.wakeTime : defaults.wakeTime,
      sleepTime: typeof parsed.sleepTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.sleepTime) ? parsed.sleepTime : defaults.sleepTime,
      dailyActivityText: typeof parsed.dailyActivityText === 'string' ? parsed.dailyActivityText : '',
      rhythm:
        parsed.rhythm === 'pomodoro_50' || parsed.rhythm === 'deep_90' || parsed.rhythm === 'short_25'
          ? parsed.rhythm
          : defaults.rhythm,
      peakFocus:
        parsed.peakFocus === 'morning' || parsed.peakFocus === 'afternoon' || parsed.peakFocus === 'night'
          ? parsed.peakFocus
          : defaults.peakFocus,
      commitments: Array.isArray(parsed.commitments) ? parsed.commitments : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      schedule: parsed.schedule && Array.isArray(parsed.schedule.blocks) ? parsed.schedule : null,
    };
  } catch {
    return createDefaultPlannerState();
  }
}

export function savePlannerState(state: PlannerState): void {
  try {
    localStorage.setItem(PLANNER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeArabic(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function getRhythmConfig(rhythm: StudyRhythm): { focusMin: number; breakMin: number } {
  switch (rhythm) {
    case 'deep_90':
      return { focusMin: 90, breakMin: 15 };
    case 'short_25':
      return { focusMin: 25, breakMin: 5 };
    case 'pomodoro_50':
    default:
      return { focusMin: 50, breakMin: 10 };
  }
}

const HEAVY_SUBJECTS = new Set(['فيزياء', 'كيمياء', 'رياضيات']);

function orderTasksPractically(
  tasks: PlannedLessonTask[],
  peakFocus: PlannerState['peakFocus'],
): PlannedLessonTask[] {
  const priorityScore = (p: PlannedLessonTask['priority']) =>
    p === 'high' ? 3 : p === 'medium' ? 2 : 1;

  const sorted = [...tasks].sort((a, b) => {
    const pDiff = priorityScore(b.priority) - priorityScore(a.priority);
    if (pDiff !== 0) return pDiff;
    const aHeavy = HEAVY_SUBJECTS.has(a.subject) ? 1 : 0;
    const bHeavy = HEAVY_SUBJECTS.has(b.subject) ? 1 : 0;
    if (peakFocus === 'morning') return bHeavy - aHeavy;
    return aHeavy - bHeavy;
  });

  // Interleave heavy and lighter tasks when possible to reduce mental fatigue
  const heavy = sorted.filter((t) => HEAVY_SUBJECTS.has(t.subject));
  const light = sorted.filter((t) => !HEAVY_SUBJECTS.has(t.subject));
  const interleaved: PlannedLessonTask[] = [];

  while (heavy.length > 0 || light.length > 0) {
    if (heavy.length > 0) interleaved.push(heavy.shift()!);
    if (light.length > 0) interleaved.push(light.shift()!);
  }

  return interleaved;
}

interface TimeInterval {
  start: number;
  end: number;
  title: string;
  kind: 'commitment' | 'break';
  tip?: string;
}

export function buildLocalStudySchedule(state: PlannerState): StudySchedulePlan {
  const wakeMin = parseTimeToMinutes(state.wakeTime);
  let sleepMin = parseTimeToMinutes(state.sleepTime);
  if (sleepMin <= wakeMin) {
    sleepMin += 1440;
  }

  const { focusMin, breakMin } = getRhythmConfig(state.rhythm);
  const blocked: TimeInterval[] = [];

  // Morning warm-up buffer (20 mins after waking)
  if (sleepMin - wakeMin > 120) {
    blocked.push({
      start: wakeMin,
      end: wakeMin + 20,
      title: 'روتين الصباح والفطار',
      kind: 'break',
      tip: 'ابدأ بكوباية مياه وفطار خفيف قبل ما تفتح الكتب.',
    });
  }

  // Add user's fixed commitments normalized into the wake..sleep window
  for (const c of state.commitments) {
    let s = parseTimeToMinutes(c.startTime);
    let e = parseTimeToMinutes(c.endTime);
    if (s < wakeMin && sleepMin > 1440) {
      s += 1440;
      e += 1440;
    }
    if (e <= s) e += 1440;
    const clampedStart = Math.max(wakeMin, s);
    const clampedEnd = Math.min(sleepMin, e);
    if (clampedEnd > clampedStart) {
      blocked.push({
        start: clampedStart,
        end: clampedEnd,
        title: c.title,
        kind: 'commitment',
        tip: 'التزام يومي ثابت',
      });
    }
  }

  // Add a midday lunch & rest block if 14:00-15:00 isn't already occupied
  const lunchStart = 14 * 60;
  const lunchEnd = 14 * 60 + 45;
  const hasLunchOverlap = blocked.some(
    (b) => Math.max(b.start, lunchStart) < Math.min(b.end, lunchEnd),
  );
  if (!hasLunchOverlap && lunchStart >= wakeMin + 60 && lunchEnd <= sleepMin - 90) {
    blocked.push({
      start: lunchStart,
      end: lunchEnd,
      title: 'غداء وراحة الظهيرة',
      kind: 'break',
      tip: 'افصل عن المذاكرة تماماً عشان تجدد تركيزك.',
    });
  }

  blocked.sort((a, b) => a.start - b.start);

  // Merge overlapping blocked intervals cleanly while preserving distinct labels
  const mergedBlocked: TimeInterval[] = [];
  for (const item of blocked) {
    const prev = mergedBlocked[mergedBlocked.length - 1];
    if (prev && item.start < prev.end) {
      if (item.kind === 'commitment' && prev.kind === 'break') {
        mergedBlocked[mergedBlocked.length - 1] = item;
      } else if (item.end > prev.end) {
        mergedBlocked.push({
          ...item,
          start: prev.end,
        });
      }
    } else {
      mergedBlocked.push(item);
    }
  }

  // Compute free windows
  const freeWindows: Array<{ start: number; end: number }> = [];
  let cursor = wakeMin;
  for (const b of mergedBlocked) {
    if (b.start > cursor) {
      freeWindows.push({ start: cursor, end: b.start });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < sleepMin - 20) {
    freeWindows.push({ start: cursor, end: sleepMin - 20 });
  }

  // Expand tasks into focus chunks
  const orderedTasks = orderTasksPractically(state.tasks, state.peakFocus);
  const taskChunks: Array<{
    task: PlannedLessonTask;
    chunkDuration: number;
    partLabel: string;
  }> = [];

  for (const task of orderedTasks) {
    let remaining = Math.max(15, task.durationMin);
    const totalParts = Math.ceil(remaining / focusMin);
    let part = 1;
    while (remaining > 0) {
      const chunk = Math.min(remaining, focusMin);
      taskChunks.push({
        task,
        chunkDuration: chunk,
        partLabel: totalParts > 1 ? ` (جزء ${part}/${totalParts})` : '',
      });
      remaining -= chunk;
      part += 1;
    }
  }

  const scheduledBlocks: ScheduleBlock[] = [];

  // Push blocked items first (we will sort chronologically at the end)
  mergedBlocked.forEach((b, idx) => {
    scheduledBlocks.push({
      id: `blk-fixed-${idx}-${b.start}`,
      startTime: formatMinutesToHHMM(b.start),
      endTime: formatMinutesToHHMM(b.end),
      durationMin: b.end - b.start,
      kind: b.kind,
      title: b.title,
      tip: b.tip,
      done: false,
    });
  });

  // Pack task chunks into free windows
  let chunkIdx = 0;
  for (const win of freeWindows) {
    let pos = win.start;
    while (chunkIdx < taskChunks.length && pos + 15 <= win.end) {
      const available = win.end - pos;
      const current = taskChunks[chunkIdx];
      const alloc = Math.min(current.chunkDuration, available);

      if (alloc < 15) break;

      const taskTypeTip =
        current.task.taskType === 'practice'
          ? 'حل بإيدك وسجّل أي فكرة تغلط فيها في سجل الأخطاء.'
          : current.task.taskType === 'review'
            ? 'سمّع القوانين والمفاهيم الأساسية من ذاكرتك قبل ما تراجع.'
            : 'اقرأ العناصر الرئيسية الأول وبعدين طبّق بسؤالين سريعين.';

      scheduledBlocks.push({
        id: `blk-study-${chunkIdx}-${pos}`,
        startTime: formatMinutesToHHMM(pos),
        endTime: formatMinutesToHHMM(pos + alloc),
        durationMin: alloc,
        kind: current.task.taskType,
        title: `${current.task.lesson}${current.partLabel}`,
        subject: current.task.subject,
        lesson: current.task.lesson,
        tip: taskTypeTip,
        done: false,
      });

      pos += alloc;

      if (alloc < current.chunkDuration) {
        current.chunkDuration -= alloc;
      } else {
        chunkIdx += 1;
      }

      // Insert break after study chunk if there is enough remaining time
      if (chunkIdx < taskChunks.length && pos + breakMin + 15 <= win.end) {
        scheduledBlocks.push({
          id: `blk-brk-${pos}`,
          startTime: formatMinutesToHHMM(pos),
          endTime: formatMinutesToHHMM(pos + breakMin),
          durationMin: breakMin,
          kind: 'break',
          title: 'استراحة قصيرة',
          tip: 'قوم اتحرك واشرب مياه وابعد عن الموبايل عشان عينك ترتاح.',
          done: false,
        });
        pos += breakMin;
      }
    }
  }

  // End-of-day wind-down & quick review before sleep
  if (sleepMin - wakeMin >= 180) {
    const reviewStart = sleepMin - 20;
    const overlapsReview = scheduledBlocks.some((b) => {
      let s = parseTimeToMinutes(b.startTime);
      let e = parseTimeToMinutes(b.endTime);
      if (s < wakeMin && sleepMin > 1440) {
        s += 1440;
        e += 1440;
      }
      if (e <= s) e += 1440;
      return Math.max(s, reviewStart) < Math.min(e, sleepMin);
    });
    if (!overlapsReview) {
      scheduledBlocks.push({
        id: `blk-wrap-${reviewStart}`,
        startTime: formatMinutesToHHMM(reviewStart),
        endTime: formatMinutesToHHMM(sleepMin),
        durationMin: 20,
        kind: 'review',
        title: 'قفل اليوم ومراجعة سريعة',
        tip: 'راجع ملخص اللي ذاكرته النهارده وجهز شنطة وكتب بكرة قبل النوم.',
        done: false,
      });
    }
  }

  // Sort chronologically relative to wakeTime
  const relativeMinute = (hhmm: string) => {
    const m = parseTimeToMinutes(hhmm);
    return m < wakeMin ? m + 1440 : m;
  };

  scheduledBlocks.sort((a, b) => relativeMinute(a.startTime) - relativeMinute(b.startTime));

  const studyBlocks = scheduledBlocks.filter(
    (b) => b.kind === 'study' || b.kind === 'practice' || b.kind === 'review',
  );
  const totalStudyMin = studyBlocks.reduce((sum, b) => sum + b.durationMin, 0);
  const unscheduledCount = taskChunks.length - chunkIdx;

  const summary =
    unscheduledCount > 0
      ? `تم تنظيم ${studyBlocks.length} فقرة مذاكرة بإجمالي ${Math.round((totalStudyMin / 60) * 10) / 10} ساعة. في ${unscheduledCount} جزء زيادة عن وقت اليوم المتاح، تقدر تقلل مدة بعض المهام أو ترحّلها لبكرة.`
      : `جدولك العملي جاهز: ${studyBlocks.length} فقرة مذاكرة ومراجعة بإجمالي ${Math.round((totalStudyMin / 60) * 10) / 10} ساعة مع فواصل راحة والتزاماتك اليومية.`;

  const tips = [
    'ابدأ بأول فقرة في الجدول من غير تسويف — أول 10 دقائق هما أصعب جزء.',
    'اقفل إشعارات الموبايل وقت الجلسة وخلي الموبايل في مكان بعيد عن إيدك.',
    'بعد كل درس تخلصه، ادخل على تبويب «اختبار» وحل 5 أسئلة تثبّت بيهم المعلومة.',
  ];

  if (state.dailyActivityText.trim()) {
    tips.unshift(
      'ملاحظة: التنظيم التلقائي المحلي ركّز على المواعيد الرقمية المضافة في «الالتزامات الثابتة». لو كتبت مواعيد في النص الحر، استخدم «نظّم جدولي بالذكاء الاصطناعي» عشان يقرأها بدقة.',
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    mode: 'local',
    summary,
    tips,
    blocks: scheduledBlocks,
  };
}
