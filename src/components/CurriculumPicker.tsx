import { useMemo, useState, useEffect } from 'react';
import { findCurriculumGroups } from '../data/curriculum';

interface CurriculumPickerProps {
  subject: string;
  currentLesson: string;
  disabled?: boolean;
  onSelectLesson: (lesson: string) => void;
}

export function CurriculumPicker({
  subject,
  currentLesson,
  disabled = false,
  onSelectLesson,
}: CurriculumPickerProps) {
  const groups = useMemo(() => findCurriculumGroups(subject), [subject]);
  const [selectedGroupIdx, setSelectedGroupIdx] = useState<number>(0);

  useEffect(() => {
    setSelectedGroupIdx(0);
  }, [subject]);

  if (groups.length === 0) return null;

  const activeGroup = groups[selectedGroupIdx] ?? groups[0];

  return (
    <div className="pt-2 border-t border-[#dcd9f2] dark:border-[#2d2a5c] space-y-2.5">
      <div className="text-xs font-medium text-[#625f8c] dark:text-[#a3a0cf]">
        أو اختر مباشرة من فهرس منهج 3 ثانوي علمي مصري:
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="sr-only" htmlFor="curriculum-unit">
            الباب أو الوحدة
          </label>
          <select
            id="curriculum-unit"
            value={selectedGroupIdx}
            onChange={(e) => setSelectedGroupIdx(Number(e.target.value))}
            disabled={disabled}
            className="w-full min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
          >
            {groups.map((g, idx) => (
              <option key={g.groupTitle} value={idx}>
                {g.groupTitle}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor="curriculum-lesson">
            اختر الدرس
          </label>
          <select
            id="curriculum-lesson"
            value={
              activeGroup.lessons.includes(currentLesson) ? currentLesson : ''
            }
            onChange={(e) => {
              if (e.target.value) {
                onSelectLesson(e.target.value);
              }
            }}
            disabled={disabled}
            className="w-full min-h-[42px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
          >
            <option value="">اختر الدرس من القائمة…</option>
            {activeGroup.lessons.map((l, idx) => (
              <option key={l} value={l}>
                {idx + 1}. {l}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
