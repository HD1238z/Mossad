import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Scale,
} from 'lucide-react';
import { MATH_BRANCHES, type MathBranchSpec } from '../data/curriculum';
import {
  loadProgressState,
  makeLessonKey,
  saveProgressState,
  type StoredProgress,
} from '../lib/progressStorage';
import type { LessonStatus } from '../types';

interface MathPanelProps {
  onOpenKeys: (subject: string, lesson: string) => void;
  onOpenLaws: (subject: string, lesson: string) => void;
  onOpenQuiz: (subject: string, lesson: string) => void;
}

export function MathPanel({
  onOpenKeys,
  onOpenLaws,
  onOpenQuiz,
}: MathPanelProps) {
  const [divisionFilter, setDivisionFilter] = useState<'all' | 'pure' | 'applied'>(
    'all',
  );
  const [branchFilter, setBranchFilter] = useState<'all' | MathBranchSpec['id']>(
    'all',
  );
  const [progress, setProgress] = useState<StoredProgress>(() => loadProgressState());

  const updateStatus = (lesson: string, target: 'done' | 'backlog') => {
    const key = makeLessonKey('رياضيات', lesson);
    setProgress((prev) => {
      const current = prev.lessonStatuses[key] ?? 'pending';
      const nextStatus: LessonStatus = current === target ? 'pending' : target;
      const nextMap = { ...prev.lessonStatuses };
      if (nextStatus === 'pending') {
        delete nextMap[key];
      } else {
        nextMap[key] = nextStatus;
      }
      const next: StoredProgress = { ...prev, lessonStatuses: nextMap };
      saveProgressState(next);
      return next;
    });
  };

  const branchStats = useMemo(() => {
    return MATH_BRANCHES.map((branch) => {
      const lessons = branch.units.flatMap((u) => u.lessons);
      let done = 0;
      let backlog = 0;
      for (const l of lessons) {
        const st = progress.lessonStatuses[makeLessonKey('رياضيات', l)];
        if (st === 'done') done += 1;
        else if (st === 'backlog') backlog += 1;
      }
      const total = lessons.length;
      const percent = total > 0 ? Math.round((done / total) * 100) : 0;
      return {
        ...branch,
        total,
        done,
        backlog,
        remaining: total - done,
        percent,
      };
    });
  }, [progress.lessonStatuses]);

  const divisionTotals = useMemo(() => {
    const calc = (div: 'pure' | 'applied') => {
      const list = branchStats.filter((b) => b.division === div);
      const total = list.reduce((s, b) => s + b.total, 0);
      const done = list.reduce((s, b) => s + b.done, 0);
      const backlog = list.reduce((s, b) => s + b.backlog, 0);
      return {
        total,
        done,
        backlog,
        percent: total > 0 ? Math.round((done / total) * 100) : 0,
      };
    };
    const pure = calc('pure');
    const applied = calc('applied');
    const total = pure.total + applied.total;
    const done = pure.done + applied.done;
    const backlog = pure.backlog + applied.backlog;
    return {
      pure,
      applied,
      overall: {
        total,
        done,
        backlog,
        remaining: total - done,
        percent: total > 0 ? Math.round((done / total) * 100) : 0,
      },
    };
  }, [branchStats]);

  const visibleBranches = useMemo(() => {
    return branchStats.filter((b) => {
      if (divisionFilter !== 'all' && b.division !== divisionFilter) return false;
      if (branchFilter !== 'all' && b.id !== branchFilter) return false;
      return true;
    });
  }, [branchStats, divisionFilter, branchFilter]);

  return (
    <div className="space-y-6">
      {/* Division & Overall KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            أولاً: الرياضيات البحتة (جبر وتفاضل)
          </div>
          <div className="text-2xl font-bold text-[#4b3fe0] dark:text-[#8c82ff] mt-1 tabular-nums">
            {divisionTotals.pure.percent}% · {divisionTotals.pure.done}/
            {divisionTotals.pure.total}
          </div>
          <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf] mt-1 tabular-nums">
            تراكمات: {divisionTotals.pure.backlog} درس
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            ثانياً: الرياضيات التطبيقية (استاتيكا وديناميكا)
          </div>
          <div className="text-2xl font-bold text-[#4b3fe0] dark:text-[#8c82ff] mt-1 tabular-nums">
            {divisionTotals.applied.percent}% · {divisionTotals.applied.done}/
            {divisionTotals.applied.total}
          </div>
          <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf] mt-1 tabular-nums">
            تراكمات: {divisionTotals.applied.backlog} درس
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            إجمالي منهج الرياضيات (4 فروع)
          </div>
          <div className="text-2xl font-bold text-[#1f8f6a] dark:text-[#4fd1a1] mt-1 tabular-nums">
            {divisionTotals.overall.percent}% · {divisionTotals.overall.done}/
            {divisionTotals.overall.total}
          </div>
          <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf] mt-1 tabular-nums">
            المتبقي: {divisionTotals.overall.remaining} درس
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
              منهج الرياضيات · 3 ثانوي علمي رياضة (مصري 2026–2027)
            </h2>
            <p className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              افتح قوانين أي درس أو مفاتيح حله أو اختبر نفسك فيه، وحدّد الدروس المنجزة والتراكمات مباشرة.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#e8e6f8] dark:bg-[#110f2a]">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'pure', label: 'البحتة' },
                { id: 'applied', label: 'التطبيقية' },
              ] as const
            ).map((div) => (
              <button
                key={div.id}
                type="button"
                onClick={() => {
                  setDivisionFilter(div.id);
                  setBranchFilter('all');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  divisionFilter === div.id
                    ? 'bg-white dark:bg-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                    : 'text-[#625f8c] dark:text-[#a3a0cf]'
                }`}
              >
                {div.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setBranchFilter('all')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              branchFilter === 'all'
                ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold'
                : 'bg-[#f4f3fb] dark:bg-[#110f2a] text-[#625f8c] dark:text-[#a3a0cf]'
            }`}
          >
            كل الفروع (4)
          </button>

          {branchStats
            .filter(
              (b) => divisionFilter === 'all' || b.division === divisionFilter,
            )
            .map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBranchFilter(b.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  branchFilter === b.id
                    ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold'
                    : 'bg-[#f4f3fb] dark:bg-[#110f2a] text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                }`}
              >
                {b.title} ({b.done}/{b.total})
              </button>
            ))}
        </div>
      </div>

      {/* Branches & Units */}
      <div className="space-y-6">
        {visibleBranches.map((branch) => (
          <section
            key={branch.id}
            className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#dcd9f2] dark:border-[#2d2a5c] pb-3">
              <div>
                <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf]">
                  {branch.divisionLabel}
                </div>
                <h3 className="text-lg font-bold text-[#1b1840] dark:text-[#ecebff]">
                  {branch.title}
                </h3>
              </div>
              <div className="text-xs sm:text-sm font-medium text-[#4b3fe0] dark:text-[#8c82ff] tabular-nums">
                الإنجاز: {branch.percent}% · {branch.done} من {branch.total} درس
              </div>
            </div>

            <div className="space-y-4">
              {branch.units.map((unit) => (
                <div
                  key={unit.groupTitle}
                  className="border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl overflow-hidden"
                >
                  <div className="bg-[#f8f7fd] dark:bg-[#110f2a] px-4 py-2.5 border-b border-[#dcd9f2] dark:border-[#2d2a5c] text-xs sm:text-sm font-bold text-[#1b1840] dark:text-[#ecebff]">
                    {unit.groupTitle.replace(/^.*?—\s*/, '')}
                  </div>

                  <div className="divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
                    {unit.lessons.map((lesson, idx) => {
                      const status =
                        progress.lessonStatuses[
                          makeLessonKey('رياضيات', lesson)
                        ] ?? 'pending';
                      const isDone = status === 'done';
                      const isBacklog = status === 'backlog';
                      const fullTopic = `${branch.title} - ${lesson}`;

                      return (
                        <div
                          key={lesson}
                          className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                        >
                          <div className="text-sm leading-relaxed tabular-nums">
                            <span className="text-[#625f8c] dark:text-[#a3a0cf] ml-1.5">
                              {idx + 1}.
                            </span>
                            <span
                              className={
                                isDone
                                  ? 'text-[#1f8f6a] dark:text-[#4fd1a1] font-medium'
                                  : isBacklog
                                    ? 'text-[#c23a5a] dark:text-[#ff7a97] font-medium'
                                    : 'text-[#1b1840] dark:text-[#ecebff]'
                              }
                            >
                              {lesson}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenLaws('رياضيات', fullTopic)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#4b3fe0] dark:text-[#8c82ff] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>القوانين</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenKeys('رياضيات', fullTopic)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>مفاتيح الحل</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenQuiz('رياضيات', fullTopic)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <ClipboardCheck
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>اختبار</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => updateStatus(lesson, 'done')}
                              aria-pressed={isDone}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                isDone
                                  ? 'bg-[#1f8f6a] dark:bg-[#4fd1a1] text-white dark:text-[#110f2a] border-[#1f8f6a] dark:border-[#4fd1a1]'
                                  : 'border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf]'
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
                              onClick={() => updateStatus(lesson, 'backlog')}
                              aria-pressed={isBacklog}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                isBacklog
                                  ? 'bg-[#c23a5a] dark:bg-[#ff7a97] text-white dark:text-[#110f2a] border-[#c23a5a] dark:border-[#ff7a97]'
                                  : 'border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf]'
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
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
