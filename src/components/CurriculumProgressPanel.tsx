import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { CURRICULUM } from '../data/curriculum';
import {
  getSubjectsForTrack,
  loadProgressState,
  makeLessonKey,
  saveProgressState,
  type StoredProgress,
} from '../lib/progressStorage';
import type { DailyGoal, LessonStatus, StudyTrack, Subject } from '../types';

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface SubjectStats {
  subject: Subject;
  total: number;
  done: number;
  backlog: number;
  remaining: number;
  percent: number;
  backlogPercent: number;
}

interface CurriculumProgressPanelProps {
  track: StudyTrack;
}

export function CurriculumProgressPanel({ track }: CurriculumProgressPanelProps) {
  const subjectList = useMemo(() => getSubjectsForTrack(track), [track]);
  const [state, setState] = useState<StoredProgress>(() => loadProgressState());
  const [lessonFilter, setLessonFilter] = useState<
    'all' | 'remaining' | 'backlog' | 'done'
  >('all');
  const [goalInput, setGoalInput] = useState('');
  const [goalScope, setGoalScope] = useState<'subject' | 'all'>('subject');

  const todayKey = useMemo(() => getTodayKey(), []);

  const updateState = (updater: (prev: StoredProgress) => StoredProgress) => {
    setState((prev) => {
      const next = updater(prev);
      saveProgressState(next);
      return next;
    });
  };

  const activeSubject = subjectList.includes(state.selectedSubject)
    ? state.selectedSubject
    : (subjectList[0] ?? 'فيزياء');

  useEffect(() => {
    if (!subjectList.includes(state.selectedSubject)) {
      updateState((prev) => ({
        ...prev,
        selectedSubject: subjectList[0] ?? 'فيزياء',
      }));
    }
  }, [track, subjectList, state.selectedSubject]);

  const subjectStatsList: SubjectStats[] = useMemo(() => {
    return subjectList.map((subject) => {
      const groups = CURRICULUM[subject];
      const allLessons = groups.flatMap((g) => g.lessons);
      const total = allLessons.length;
      let done = 0;
      let backlog = 0;

      for (const lesson of allLessons) {
        const status = state.lessonStatuses[makeLessonKey(subject, lesson)];
        if (status === 'done') done += 1;
        else if (status === 'backlog') backlog += 1;
      }

      const remaining = total - done;
      const percent = total > 0 ? Math.round((done / total) * 100) : 0;
      const backlogPercent = total > 0 ? Math.round((backlog / total) * 100) : 0;

      return {
        subject,
        total,
        done,
        backlog,
        remaining,
        percent,
        backlogPercent,
      };
    });
  }, [state.lessonStatuses]);

  const totals = useMemo(() => {
    let total = 0;
    let done = 0;
    let backlog = 0;
    for (const s of subjectStatsList) {
      total += s.total;
      done += s.done;
      backlog += s.backlog;
    }
    const remaining = total - done;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, backlog, remaining, percent };
  }, [subjectStatsList]);

  const toggleLessonStatus = (
    subject: Subject,
    lesson: string,
    target: 'done' | 'backlog',
  ) => {
    const key = makeLessonKey(subject, lesson);
    updateState((prev) => {
      const current = prev.lessonStatuses[key] ?? 'pending';
      const nextStatus: LessonStatus = current === target ? 'pending' : target;
      const nextMap = { ...prev.lessonStatuses };
      if (nextStatus === 'pending') {
        delete nextMap[key];
      } else {
        nextMap[key] = nextStatus;
      }
      return { ...prev, lessonStatuses: nextMap };
    });
  };

  const setSelectedSubject = (subject: Subject) => {
    updateState((prev) => ({ ...prev, selectedSubject: subject }));
  };

  const todayGoals = useMemo(
    () =>
      state.dailyGoals.filter(
        (g) => g.date === todayKey && subjectList.includes(g.subject),
      ),
    [state.dailyGoals, todayKey, subjectList],
  );

  const subjectTodayGoals = useMemo(
    () => todayGoals.filter((g) => g.subject === activeSubject),
    [todayGoals, activeSubject],
  );

  const visibleGoals =
    goalScope === 'subject' ? subjectTodayGoals : todayGoals;

  const todayDoneCount = todayGoals.filter((g) => g.done).length;
  const subjectTodayDoneCount = subjectTodayGoals.filter((g) => g.done).length;

  const handleAddGoal = (customText?: string) => {
    const text = (customText ?? goalInput).trim();
    if (!text) return;

    const newGoal: DailyGoal = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      subject: activeSubject,
      text,
      done: false,
      date: todayKey,
    };

    updateState((prev) => ({
      ...prev,
      dailyGoals: [newGoal, ...prev.dailyGoals],
    }));

    if (!customText) {
      setGoalInput('');
    }
  };

  const handleToggleGoal = (id: number) => {
    updateState((prev) => ({
      ...prev,
      dailyGoals: prev.dailyGoals.map((g) =>
        g.id === id ? { ...g, done: !g.done } : g,
      ),
    }));
  };

  const handleDeleteGoal = (id: number) => {
    updateState((prev) => ({
      ...prev,
      dailyGoals: prev.dailyGoals.filter((g) => g.id !== id),
    }));
  };

  const activeGroups = CURRICULUM[activeSubject];
  const activeSubjectLessons = useMemo(
    () => activeGroups.flatMap((g) => g.lessons),
    [activeGroups],
  );

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            إنجاز المنهج الكلي
          </div>
          <div className="text-2xl font-bold text-[#4b3fe0] dark:text-[#8c82ff] mt-1 tabular-nums">
            {totals.percent}%
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            الدروس المنجزة
          </div>
          <div className="text-2xl font-bold text-[#1f8f6a] dark:text-[#4fd1a1] mt-1 tabular-nums">
            {totals.done} من {totals.total}
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            الدروس المتبقية
          </div>
          <div className="text-2xl font-bold text-[#1b1840] dark:text-[#ecebff] mt-1 tabular-nums">
            {totals.remaining} درس
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            التراكمات الحالية
          </div>
          <div className="text-2xl font-bold text-[#c23a5a] dark:text-[#ff7a97] mt-1 tabular-nums">
            {totals.backlog} درس
          </div>
        </div>
      </div>

      {/* Bar Chart + Summary Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Visual Percentage Bar Chart */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
              الرسم البياني لإنجاز المنهج
            </h2>
            <div className="flex items-center gap-3 text-xs text-[#625f8c] dark:text-[#a3a0cf]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#4b3fe0] dark:bg-[#8c82ff]" />
                <span>منجز</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#c23a5a] dark:bg-[#ff7a97]" />
                <span>تراكمات</span>
              </span>
            </div>
          </div>

          <div className="space-y-3.5 pt-1">
            {subjectStatsList.map((stat) => {
              const isSelected = activeSubject === stat.subject;
              const clampedBacklogPct = Math.min(
                stat.backlogPercent,
                100 - stat.percent,
              );
              return (
                <button
                  key={stat.subject}
                  type="button"
                  onClick={() => setSelectedSubject(stat.subject)}
                  className={`w-full text-right rounded-lg p-2.5 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#4b3fe0] dark:border-[#8c82ff] bg-[#f4f3fb] dark:bg-[#110f2a]'
                      : 'border-transparent hover:bg-[#f8f7fd] dark:hover:bg-[#110f2a]/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-sm mb-1.5 tabular-nums">
                    <span className="font-bold text-[#1b1840] dark:text-[#ecebff]">
                      {stat.subject}
                    </span>
                    <span className="text-xs text-[#625f8c] dark:text-[#a3a0cf]">
                      <span className="font-bold text-[#4b3fe0] dark:text-[#8c82ff]">
                        {stat.percent}%
                      </span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        {stat.done}/{stat.total} منجز
                      </span>
                      {stat.backlog > 0 && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#c23a5a] dark:text-[#ff7a97] font-medium">
                            {stat.backlog} تراكم
                          </span>
                        </>
                      )}
                    </span>
                  </div>

                  <div
                    className="h-3.5 w-full rounded-md bg-[#e8e6f8] dark:bg-[#2d2a5c] overflow-hidden flex"
                    role="img"
                    aria-label={`${stat.subject}: ${stat.percent}% منجز و ${stat.backlog} تراكمات`}
                  >
                    <div
                      className="h-full bg-[#4b3fe0] dark:bg-[#8c82ff] transition-[width] duration-200"
                      style={{ width: `${stat.percent}%` }}
                    />
                    <div
                      className="h-full bg-[#c23a5a] dark:bg-[#ff7a97] transition-[width] duration-200"
                      style={{ width: `${clampedBacklogPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Comprehensive Curriculum Table */}
        <div className="lg:col-span-7 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
              جدول متابعة المنهج والتراكمات لكل مادة
            </h2>
            <p className="text-xs text-[#625f8c] dark:text-[#a3a0cf] mt-0.5">
              اضغط على أي مادة في الجدول لتحديث دروسها وأهداف اليوم الخاصة بها.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#dcd9f2] dark:border-[#2d2a5c] text-xs text-[#625f8c] dark:text-[#a3a0cf]">
                  <th className="py-2.5 px-2 font-semibold">المادة</th>
                  <th className="py-2.5 px-2 font-semibold">الكل</th>
                  <th className="py-2.5 px-2 font-semibold">المنجزة</th>
                  <th className="py-2.5 px-2 font-semibold">المتبقية</th>
                  <th className="py-2.5 px-2 font-semibold">التراكمات</th>
                  <th className="py-2.5 px-2 font-semibold">النسبة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
                {subjectStatsList.map((stat) => {
                  const isSelected = activeSubject === stat.subject;
                  return (
                    <tr
                      key={stat.subject}
                      onClick={() => setSelectedSubject(stat.subject)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#4b3fe0]/5 dark:bg-[#8c82ff]/10'
                          : 'hover:bg-[#f8f7fd] dark:hover:bg-[#110f2a]/60'
                      }`}
                    >
                      <td className="py-3 px-2 font-bold text-[#1b1840] dark:text-[#ecebff] whitespace-nowrap">
                        {stat.subject}
                      </td>
                      <td className="py-3 px-2 text-[#625f8c] dark:text-[#a3a0cf]">
                        {stat.total}
                      </td>
                      <td className="py-3 px-2 font-semibold text-[#1f8f6a] dark:text-[#4fd1a1]">
                        {stat.done}
                      </td>
                      <td className="py-3 px-2 text-[#1b1840] dark:text-[#ecebff]">
                        {stat.remaining}
                      </td>
                      <td className="py-3 px-2 font-semibold text-[#c23a5a] dark:text-[#ff7a97]">
                        {stat.backlog}
                      </td>
                      <td className="py-3 px-2 font-bold text-[#4b3fe0] dark:text-[#8c82ff]">
                        {stat.percent}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#dcd9f2] dark:border-[#2d2a5c] font-bold bg-[#f8f7fd] dark:bg-[#110f2a]">
                  <td className="py-3 px-2 text-[#1b1840] dark:text-[#ecebff]">
                    الإجمالي
                  </td>
                  <td className="py-3 px-2 text-[#625f8c] dark:text-[#a3a0cf]">
                    {totals.total}
                  </td>
                  <td className="py-3 px-2 text-[#1f8f6a] dark:text-[#4fd1a1]">
                    {totals.done}
                  </td>
                  <td className="py-3 px-2 text-[#1b1840] dark:text-[#ecebff]">
                    {totals.remaining}
                  </td>
                  <td className="py-3 px-2 text-[#c23a5a] dark:text-[#ff7a97]">
                    {totals.backlog}
                  </td>
                  <td className="py-3 px-2 text-[#4b3fe0] dark:text-[#8c82ff]">
                    {totals.percent}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Workspace: Daily Goals (by selected subject) + Subject Lesson Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Goals & Achievements for Selected Subject */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target
                className="w-4 h-4 text-[#4b3fe0] dark:text-[#8c82ff]"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                أهداف اليوم · {activeSubject}
              </h2>
            </div>

            <select
              aria-label="المادة المختارة لدراسة اليوم"
              value={activeSubject}
              onChange={(e) => setSelectedSubject(e.target.value as Subject)}
              className="min-h-[36px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-2.5 py-1 text-xs font-medium text-[#1b1840] dark:text-[#ecebff]"
            >
              {subjectList.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Daily Achievement Counter */}
          <div className="rounded-lg bg-[#f4f3fb] dark:bg-[#110f2a] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm tabular-nums">
              <span className="font-medium text-[#1b1840] dark:text-[#ecebff]">
                إنجاز {activeSubject} اليوم: {subjectTodayDoneCount} من{' '}
                {subjectTodayGoals.length}
              </span>
              <span className="text-[#625f8c] dark:text-[#a3a0cf]">
                كل المواد اليوم: {todayDoneCount}/{todayGoals.length}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#dcd9f2] dark:bg-[#2d2a5c] overflow-hidden">
              <div
                className="h-full bg-[#1f8f6a] dark:bg-[#4fd1a1] transition-[width] duration-200"
                style={{
                  width: `${
                    subjectTodayGoals.length > 0
                      ? Math.round(
                          (subjectTodayDoneCount / subjectTodayGoals.length) * 100,
                        )
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          {/* Add Goal Form */}
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddGoal();
                }}
                placeholder={`أضف هدف مذاكرة في ${activeSubject} النهارده…`}
                className="flex-1 min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-sm text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              />
              <button
                type="button"
                onClick={() => handleAddGoal()}
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>إضافة</span>
              </button>
            </div>

            <select
              aria-label="إضافة درس من المنهج كهدف لليوم"
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  handleAddGoal(`مذاكرة وحل أسئلة: ${e.target.value}`);
                }
              }}
              className="w-full min-h-[38px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-1.5 text-xs text-[#625f8c] dark:text-[#a3a0cf]"
            >
              <option value="">+ اختر درساً من {activeSubject} لإضافته لأهداف اليوم…</option>
              {activeSubjectLessons.map((lesson, idx) => (
                <option key={lesson} value={lesson}>
                  {idx + 1}. {lesson}
                </option>
              ))}
            </select>
          </div>

          {/* Scope Toggle */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#e8e6f8] dark:bg-[#110f2a] w-fit">
            <button
              type="button"
              onClick={() => setGoalScope('subject')}
              className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                goalScope === 'subject'
                  ? 'bg-white dark:bg-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                  : 'text-[#625f8c] dark:text-[#a3a0cf]'
              }`}
            >
              أهداف {activeSubject}
            </button>
            <button
              type="button"
              onClick={() => setGoalScope('all')}
              className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                goalScope === 'all'
                  ? 'bg-white dark:bg-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                  : 'text-[#625f8c] dark:text-[#a3a0cf]'
              }`}
            >
              كل مواد اليوم ({todayGoals.length})
            </button>
          </div>

          {/* Goals List */}
          <div className="divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
            {visibleGoals.length === 0 ? (
              <p className="py-4 text-sm text-[#625f8c] dark:text-[#a3a0cf]">
                مفيش أهداف متضافة لـ {activeSubject} النهارده. اكتب هدفك أو اختار درس من القائمة.
              </p>
            ) : (
              visibleGoals.map((goal) => (
                <div
                  key={goal.id}
                  className="py-3 flex items-start justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleGoal(goal.id)}
                    className="flex items-start gap-2.5 text-right flex-1 cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        goal.done
                          ? 'bg-[#1f8f6a] dark:bg-[#4fd1a1] border-[#1f8f6a] dark:border-[#4fd1a1] text-white dark:text-[#110f2a]'
                          : 'border-[#dcd9f2] dark:border-[#2d2a5c]'
                      }`}
                    >
                      {goal.done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    </span>
                    <span className="space-y-0.5">
                      <span
                        className={`block text-sm ${
                          goal.done
                            ? 'line-through text-[#625f8c] dark:text-[#a3a0cf]'
                            : 'text-[#1b1840] dark:text-[#ecebff] font-medium'
                        }`}
                      >
                        {goal.text}
                      </span>
                      {goalScope === 'all' && (
                        <span className="block text-xs text-[#625f8c] dark:text-[#a3a0cf]">
                          {goal.subject}
                        </span>
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteGoal(goal.id)}
                    aria-label="حذف الهدف"
                    className="p-1.5 text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#c23a5a] dark:hover:text-[#ff7a97] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Subject Lesson Checklist (Mark Done / Backlog) */}
        <div className="lg:col-span-7 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                تحديث دروس {activeSubject} (المنجز والتراكمات)
              </h2>
              <p className="text-xs text-[#625f8c] dark:text-[#a3a0cf] mt-0.5">
                علّم كل درس خلصته بـ «منجز» أو أي درس متأخر بـ «تراكم» عشان الجدول والرسم البياني يتحدثوا فوراً.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {subjectList.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSubject(s)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    activeSubject === s
                      ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold'
                      : 'bg-[#f4f3fb] dark:bg-[#110f2a] text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#e8e6f8] dark:bg-[#110f2a]">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'remaining', label: 'المتبقي' },
                  { id: 'backlog', label: 'التراكمات' },
                  { id: 'done', label: 'المنجز' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLessonFilter(f.id)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    lessonFilter === f.id
                      ? 'bg-white dark:bg-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                      : 'text-[#625f8c] dark:text-[#a3a0cf]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {activeGroups.map((group) => {
              const filteredLessons = group.lessons.filter((lesson) => {
                const status =
                  state.lessonStatuses[makeLessonKey(activeSubject, lesson)] ??
                  'pending';
                if (lessonFilter === 'done') return status === 'done';
                if (lessonFilter === 'backlog') return status === 'backlog';
                if (lessonFilter === 'remaining') return status !== 'done';
                return true;
              });

              if (filteredLessons.length === 0) return null;

              return (
                <div
                  key={group.groupTitle}
                  className="border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl overflow-hidden"
                >
                  <div className="bg-[#f8f7fd] dark:bg-[#110f2a] px-4 py-2.5 border-b border-[#dcd9f2] dark:border-[#2d2a5c] text-xs sm:text-sm font-bold text-[#1b1840] dark:text-[#ecebff]">
                    {group.groupTitle}
                  </div>
                  <div className="divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
                    {filteredLessons.map((lesson) => {
                      const status =
                        state.lessonStatuses[
                          makeLessonKey(activeSubject, lesson)
                        ] ?? 'pending';
                      const isDone = status === 'done';
                      const isBacklog = status === 'backlog';

                      return (
                        <div
                          key={lesson}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <span
                            className={`text-sm leading-relaxed ${
                              isDone
                                ? 'text-[#1f8f6a] dark:text-[#4fd1a1] font-medium'
                                : isBacklog
                                  ? 'text-[#c23a5a] dark:text-[#ff7a97] font-medium'
                                  : 'text-[#1b1840] dark:text-[#ecebff]'
                            }`}
                          >
                            {lesson}
                          </span>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                toggleLessonStatus(
                                  activeSubject,
                                  lesson,
                                  'done',
                                )
                              }
                              aria-pressed={isDone}
                              className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                isDone
                                  ? 'bg-[#1f8f6a] dark:bg-[#4fd1a1] text-white dark:text-[#110f2a] border-[#1f8f6a] dark:border-[#4fd1a1]'
                                  : 'border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf] hover:border-[#1f8f6a] dark:hover:border-[#4fd1a1]'
                              }`}
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>منجز</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                toggleLessonStatus(
                                  activeSubject,
                                  lesson,
                                  'backlog',
                                )
                              }
                              aria-pressed={isBacklog}
                              className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                isBacklog
                                  ? 'bg-[#c23a5a] dark:bg-[#ff7a97] text-white dark:text-[#110f2a] border-[#c23a5a] dark:border-[#ff7a97]'
                                  : 'border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf] hover:border-[#c23a5a] dark:hover:border-[#ff7a97]'
                              }`}
                            >
                              <AlertTriangle
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>تراكم</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
