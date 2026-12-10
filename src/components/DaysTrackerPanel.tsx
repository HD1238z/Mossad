import { computeLongestStreak } from '../lib/storage';

interface DaysTrackerPanelProps {
  days: number[];
  onToggleDay: (index: number) => void;
}

export function DaysTrackerPanel({ days, onToggleDay }: DaysTrackerPanelProps) {
  const completedCount = days.reduce((acc, val) => acc + (val ? 1 : 0), 0);
  const longestStreak = computeLongestStreak(days);
  const percent = Math.round((completedCount / 70) * 100);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5">
          <div className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">الأيام المنجزة</div>
          <div className="text-2xl font-bold text-[#1b1840] dark:text-[#ecebff] mt-1 tabular-nums">
            {completedCount} من 70 يوم
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5">
          <div className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">أطول سلسلة متواصلة</div>
          <div className="text-2xl font-bold text-[#1b1840] dark:text-[#ecebff] mt-1 tabular-nums">
            {longestStreak} يوم
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5">
          <div className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">نسبة الإنجاز</div>
          <div className="text-2xl font-bold text-[#4b3fe0] dark:text-[#8c82ff] mt-1 tabular-nums">
            {percent}%
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
            جدول الـ 70 يوم
          </h2>
          <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            اضغط على اليوم لما تخلصه. الأيام بتتحفظ على جهازك.
          </p>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {days.map((done, idx) => {
            const isDone = Boolean(done);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onToggleDay(idx)}
                aria-pressed={isDone}
                aria-label={`يوم ${idx + 1}`}
                className={`min-h-[44px] rounded-lg border font-medium text-sm tabular-nums cursor-pointer transition-colors focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2 ${
                  isDone
                    ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] border-[#4b3fe0] dark:border-[#8c82ff]'
                    : 'bg-[#f8f7fd] dark:bg-[#110f2a] text-[#625f8c] dark:text-[#a3a0cf] border-[#dcd9f2] dark:border-[#2d2a5c] hover:border-[#4b3fe0] dark:hover:border-[#8c82ff]'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
