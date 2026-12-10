import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  KeyRound,
  Scale,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CURRICULUM } from '../data/curriculum';
import {
  getPastExamIdeasForChapter,
  PAST_EXAM_YEAR_FILTERS,
  type PastExamYearFilter,
} from '../data/pastExams';
import { callAiJson, formatAiErrorArabic, SYS_PROMPT } from '../lib/ai';
import { getSubjectsForTrack } from '../lib/progressStorage';
import type { PastExamIdea, StudyTrack, Subject } from '../types';

const AI_IDEAS_STORAGE_KEY = 'cap1_past_exam_ai_ideas';
const MASTERED_STORAGE_KEY = 'cap1_past_exam_mastered';

type StoredAiIdeasMap = Record<string, PastExamIdea[]>;

function makeChapterKey(subject: Subject, groupTitle: string): string {
  return `${subject}::${groupTitle}`;
}

function loadAiIdeas(): StoredAiIdeasMap {
  try {
    const raw = localStorage.getItem(AI_IDEAS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StoredAiIdeasMap) : {};
  } catch {
    return {};
  }
}

function saveAiIdeas(map: StoredAiIdeasMap): void {
  try {
    localStorage.setItem(AI_IDEAS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function loadMasteredIds(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(MASTERED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

function saveMasteredIds(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(MASTERED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function matchesYearFilter(idea: PastExamIdea, filter: PastExamYearFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'استرشادي') {
    return idea.years.some(
      (y) => y.includes('استرشادي') || y.includes('تجريبي'),
    );
  }
  return idea.years.some((y) => y.includes(filter));
}

interface PastExamsPanelProps {
  track: StudyTrack;
  onOpenQuiz: (subject: string, lesson: string) => void;
  onOpenKeys: (subject: string, lesson: string) => void;
  onOpenLaws: (subject: string, lesson: string) => void;
}

export function PastExamsPanel({
  track,
  onOpenQuiz,
  onOpenKeys,
  onOpenLaws,
}: PastExamsPanelProps) {
  const allowedSubjects = useMemo(() => getSubjectsForTrack(track), [track]);
  const [selectedSubject, setSelectedSubject] = useState<Subject>('فيزياء');
  const [selectedChapter, setSelectedChapter] = useState<string>(
    () => CURRICULUM['فيزياء'][0]?.groupTitle ?? '',
  );
  const [yearFilter, setYearFilter] = useState<PastExamYearFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>(
    {},
  );
  const [aiIdeasMap, setAiIdeasMap] = useState<StoredAiIdeasMap>(() =>
    loadAiIdeas(),
  );
  const [masteredMap, setMasteredMap] = useState<Record<string, boolean>>(() =>
    loadMasteredIds(),
  );
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowedSubjects.includes(selectedSubject)) {
      const nextSubj = allowedSubjects[0] ?? 'فيزياء';
      setSelectedSubject(nextSubj);
      setSelectedChapter(CURRICULUM[nextSubj]?.[0]?.groupTitle ?? '__all__');
      setGenError(null);
    }
  }, [track, allowedSubjects, selectedSubject]);

  const subjectChapters = useMemo(
    () => CURRICULUM[selectedSubject] ?? [],
    [selectedSubject],
  );

  const handleSelectSubject = (subj: Subject) => {
    setSelectedSubject(subj);
    const first = CURRICULUM[subj]?.[0]?.groupTitle ?? '__all__';
    setSelectedChapter(first);
    setGenError(null);
  };

  const chapterIdeas = useMemo(() => {
    return subjectChapters.map((group) => {
      const base = getPastExamIdeasForChapter(selectedSubject, group.groupTitle);
      const ai = aiIdeasMap[makeChapterKey(selectedSubject, group.groupTitle)] ?? [];
      const combined = [...ai, ...base];
      return {
        ...group,
        ideas: combined,
      };
    });
  }, [subjectChapters, selectedSubject, aiIdeasMap]);

  const subjectStats = useMemo(() => {
    let totalIdeas = 0;
    let masteredIdeas = 0;
    for (const ch of chapterIdeas) {
      totalIdeas += ch.ideas.length;
      for (const idea of ch.ideas) {
        if (masteredMap[idea.id]) masteredIdeas += 1;
      }
    }
    const percent =
      totalIdeas > 0 ? Math.round((masteredIdeas / totalIdeas) * 100) : 0;
    return {
      chaptersCount: chapterIdeas.length,
      totalIdeas,
      masteredIdeas,
      percent,
    };
  }, [chapterIdeas, masteredMap]);

  const displayedChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chapterIdeas
      .filter(
        (ch) => selectedChapter === '__all__' || ch.groupTitle === selectedChapter,
      )
      .map((ch) => {
        const filteredIdeas = ch.ideas.filter((idea) => {
          if (!matchesYearFilter(idea, yearFilter)) return false;
          if (!q) return true;
          return (
            idea.title.toLowerCase().includes(q) ||
            idea.ideaPattern.toLowerCase().includes(q) ||
            idea.solutionKey.toLowerCase().includes(q) ||
            idea.trap.toLowerCase().includes(q) ||
            idea.sampleQuestion.toLowerCase().includes(q) ||
            idea.years.some((y) => y.toLowerCase().includes(q))
          );
        });
        return {
          ...ch,
          filteredIdeas,
        };
      })
      .filter((ch) => selectedChapter !== '__all__' || ch.filteredIdeas.length > 0);
  }, [chapterIdeas, selectedChapter, yearFilter, searchQuery]);

  const activeChapterObj = useMemo(
    () => subjectChapters.find((c) => c.groupTitle === selectedChapter) ?? null,
    [subjectChapters, selectedChapter],
  );

  const toggleMastered = (ideaId: string) => {
    setMasteredMap((prev) => {
      const next = { ...prev };
      if (next[ideaId]) {
        delete next[ideaId];
      } else {
        next[ideaId] = true;
      }
      saveMasteredIds(next);
      return next;
    });
  };

  const toggleAnswer = (ideaId: string) => {
    setRevealedAnswers((prev) => ({
      ...prev,
      [ideaId]: !prev[ideaId],
    }));
  };

  const handleDeleteAiIdea = (groupTitle: string, ideaId: string) => {
    const key = makeChapterKey(selectedSubject, groupTitle);
    setAiIdeasMap((prev) => {
      const existing = prev[key] ?? [];
      const updated = existing.filter((item) => item.id !== ideaId);
      const next: StoredAiIdeasMap = { ...prev, [key]: updated };
      if (updated.length === 0) {
        delete next[key];
      }
      saveAiIdeas(next);
      return next;
    });
  };

  const handleGenerateMoreIdeas = async () => {
    const targetChapter = activeChapterObj ?? subjectChapters[0];
    if (!targetChapter) return;

    setGenerating(true);
    setGenError(null);

    const existingTitles = getPastExamIdeasForChapter(
      selectedSubject,
      targetChapter.groupTitle,
    )
      .concat(
        aiIdeasMap[makeChapterKey(selectedSubject, targetChapter.groupTitle)] ?? [],
      )
      .map((i) => i.title)
      .join('، ');

    const yearFocus =
      yearFilter === 'all'
        ? 'امتحانات الثانوية العامة المصرية من 2021 إلى 2025 (دور أول ودور ثان والنماذج الاسترشادية والتجريبية)'
        : yearFilter === 'استرشادي'
          ? 'النماذج الاسترشادية والتجريبية لوزارة التربية والتعليم المصرية (2021–2025)'
          : `امتحانات الثانوية العامة المصرية لعام ${yearFilter} (دور أول ودور ثان) وما يشابهها`;

    const prompt = `${SYS_PROMPT}
انت خبير تحليل امتحانات الثانوية العامة المصرية الرسمية (الصف الثالث الثانوي العلمي — المنهج المطور 2026-2027) لمادة "${selectedSubject}".
الفصل/الوحدة المطلوبة: "${targetChapter.groupTitle}"
الدروس المشمولة: ${targetChapter.lessons.join(' | ')}
التركيز الزمني: ${yearFocus}

المطلوب: استخراج 4 أفكار امتحانية حقيقية ومهمة من أفكار امتحانات الثانوية العامة المصرية السابقة في هذا الفصل تحديداً (تجنب تكرار العناوين الموجودة بالفعل: ${existingTitles || 'لا يوجد'}).
ركّز على أفكار المسائل والرسوم البيانية والتحليلية والفخاخ المشهورة في أسئلة الوزارة لهذا الفصل.

رد بـ JSON فقط بدون أي نص خارجي أو ماركداون بالصيغة التالية:
[
  {
    "title": "عنوان الفكرة الامتحانية بوضوح",
    "years": ["دور أول 2024", "استرشادي 2025"],
    "ideaPattern": "كيف وردت هذه الفكرة في الامتحانات السابقة وما الذي تختبره بالتحديد",
    "solutionKey": "طريقة الحل المباشرة أو القانون أو القاعدة الحاكمة",
    "trap": "أشهر فخ في أسئلة الاختيار من متعدد لهذه الفكرة وكيف تتفاداه",
    "sampleQuestion": "سؤال تدريبي كامل على نفس الفكرة وبنفس أسلوب امتحانات الثانوية العامة",
    "sampleAnswer": "الإجابة النموذجية المختصرة مع سبب الحل"
  }
]`;

    try {
      const generated = await callAiJson<
        Array<{
          title?: string;
          years?: string[];
          ideaPattern?: string;
          solutionKey?: string;
          trap?: string;
          sampleQuestion?: string;
          sampleAnswer?: string;
        }>
      >(prompt);

      if (!Array.isArray(generated) || generated.length === 0) {
        throw new Error('لم يتم استلام أفكار صالحة');
      }

      const now = Date.now();
      const normalized: PastExamIdea[] = generated
        .filter((item) => item && typeof item.title === 'string' && item.title.trim())
        .map((item, idx) => ({
          id: `ai-exam-${now}-${idx}`,
          title: item.title!.trim(),
          years:
            Array.isArray(item.years) && item.years.length > 0
              ? item.years.filter((y): y is string => typeof y === 'string' && y.trim().length > 0)
              : ['امتحانات سابقة'],
          ideaPattern: (item.ideaPattern || '').trim(),
          solutionKey: (item.solutionKey || '').trim(),
          trap: (item.trap || '').trim(),
          sampleQuestion: (item.sampleQuestion || '').trim(),
          sampleAnswer: (item.sampleAnswer || '').trim(),
          isAiGenerated: true,
        }));

      if (normalized.length === 0) {
        throw new Error('لم يتم استلام أفكار صالحة');
      }

      const key = makeChapterKey(selectedSubject, targetChapter.groupTitle);
      setAiIdeasMap((prev) => {
        const existing = prev[key] ?? [];
        const next: StoredAiIdeasMap = {
          ...prev,
          [key]: [...normalized, ...existing].slice(0, 16),
        };
        saveAiIdeas(next);
        return next;
      });
    } catch (err: unknown) {
      setGenError(
        formatAiErrorArabic(
          err,
          'تعذّر استخراج أفكار إضافية دلوقتي. جرّب تاني.',
        ),
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            فصول ووحدات {selectedSubject} المغطاة
          </div>
          <div className="text-2xl font-bold text-[#4b3fe0] dark:text-[#8c82ff] mt-1 tabular-nums">
            {subjectStats.chaptersCount} فصل / وحدة
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5">
          <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            أفكار امتحانات السنين السابقة ({selectedSubject})
          </div>
          <div className="text-2xl font-bold text-[#1b1840] dark:text-[#ecebff] mt-1 tabular-nums">
            {subjectStats.totalIdeas} فكرة امتحانية
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-[#625f8c] dark:text-[#a3a0cf]">إتقان أفكار المادة</span>
            <span className="font-bold text-[#1f8f6a] dark:text-[#4fd1a1] tabular-nums">
              {subjectStats.percent}% · {subjectStats.masteredIdeas}/{subjectStats.totalIdeas}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#e8e6f8] dark:bg-[#2d2a5c] overflow-hidden">
            <div
              className="h-full bg-[#1f8f6a] dark:bg-[#4fd1a1] transition-[width] duration-200"
              style={{ width: `${subjectStats.percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Subject & Filter Bar */}
      <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
              بنك أفكار امتحانات الثانوية العامة السابقة (2021–2025)
            </h2>
            <p className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              كل فصل وكل مادة بأشهر أفكار الدور الأول والدور الثاني والنماذج الاسترشادية والفخاخ وطريقة الحل.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {allowedSubjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => handleSelectSubject(subj)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  selectedSubject === subj
                    ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold'
                    : 'bg-[#f4f3fb] dark:bg-[#110f2a] text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-2 border-t border-[#dcd9f2] dark:border-[#2d2a5c]">
          <div className="md:col-span-5 relative">
            <Search
              className="w-4 h-4 text-[#625f8c] dark:text-[#a3a0cf] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`ابحث في أفكار امتحانات ${selectedSubject}…`}
              aria-label="بحث في أفكار امتحانات السنين السابقة"
              className="w-full min-h-[40px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] pr-9 pl-3 py-1.5 text-xs sm:text-sm text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
            />
          </div>

          <div className="md:col-span-7 flex flex-wrap items-center gap-1.5">
            {PAST_EXAM_YEAR_FILTERS.map((yf) => (
              <button
                key={yf.id}
                type="button"
                onClick={() => setYearFilter(yf.id)}
                className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  yearFilter === yf.id
                    ? 'bg-[#4b3fe0]/10 dark:bg-[#8c82ff]/20 text-[#4b3fe0] dark:text-[#8c82ff] border border-[#4b3fe0] dark:border-[#8c82ff] font-bold'
                    : 'bg-[#f4f3fb] dark:bg-[#110f2a] text-[#625f8c] dark:text-[#a3a0cf] border border-transparent hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                }`}
              >
                {yf.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 2-Column Chapter Navigator + Exam Ideas Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chapters Sidebar */}
        <aside className="lg:col-span-4 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpenCheck
                className="w-4 h-4 text-[#4b3fe0] dark:text-[#8c82ff]"
                aria-hidden="true"
              />
              <h3 className="text-sm sm:text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                فصول ووحدات {selectedSubject}
              </h3>
            </div>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedChapter('__all__')}
              className={`w-full text-right rounded-lg px-3 py-2.5 text-xs sm:text-sm font-medium cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                selectedChapter === '__all__'
                  ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold'
                  : 'bg-[#f8f7fd] dark:bg-[#110f2a] text-[#1b1840] dark:text-[#ecebff] hover:bg-[#e8e6f8] dark:hover:bg-[#2d2a5c]'
              }`}
            >
              <span>كل فصول {selectedSubject}</span>
              <span className="text-xs opacity-85 tabular-nums">
                {subjectStats.totalIdeas} فكرة
              </span>
            </button>

            {chapterIdeas.map((ch) => {
              const isSelected = selectedChapter === ch.groupTitle;
              const masteredCount = ch.ideas.filter(
                (i) => masteredMap[i.id],
              ).length;
              return (
                <button
                  key={ch.groupTitle}
                  type="button"
                  onClick={() => {
                    setSelectedChapter(ch.groupTitle);
                    setGenError(null);
                  }}
                  className={`w-full text-right rounded-lg px-3 py-2.5 text-xs sm:text-sm cursor-pointer transition-colors space-y-1 border ${
                    isSelected
                      ? 'border-[#4b3fe0] dark:border-[#8c82ff] bg-[#4b3fe0]/5 dark:bg-[#8c82ff]/10 text-[#1b1840] dark:text-[#ecebff]'
                      : 'border-transparent bg-[#f8f7fd] dark:bg-[#110f2a] text-[#1b1840] dark:text-[#ecebff] hover:border-[#dcd9f2] dark:hover:border-[#2d2a5c]'
                  }`}
                >
                  <div className="font-semibold leading-snug">{ch.groupTitle}</div>
                  <div className="flex items-center justify-between text-xs text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                    <span>{ch.ideas.length} أفكار امتحانية</span>
                    <span
                      className={
                        masteredCount === ch.ideas.length && ch.ideas.length > 0
                          ? 'text-[#1f8f6a] dark:text-[#4fd1a1] font-semibold'
                          : ''
                      }
                    >
                      أتقنت {masteredCount}/{ch.ideas.length}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Chapter Past Exam Ideas List */}
        <div className="lg:col-span-8 space-y-5">
          {activeChapterObj && (
            <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#4b3fe0] dark:text-[#8c82ff]">
                  {selectedSubject} · أفكار السنين السابقة
                </div>
                <h3 className="text-lg font-bold text-[#1b1840] dark:text-[#ecebff]">
                  {activeChapterObj.groupTitle}
                </h3>
                <p className="text-xs text-[#625f8c] dark:text-[#a3a0cf] leading-relaxed">
                  الدروس: {activeChapterObj.lessons.join(' · ')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleGenerateMoreIdeas()}
                  disabled={generating}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-xs sm:text-sm hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {generating
                      ? 'بستخرج أفكار امتحانات إضافية…'
                      : 'استخراج أفكار امتحانات إضافية للفصل ده'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onOpenQuiz(selectedSubject, activeChapterObj.groupTitle)
                  }
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs font-medium text-[#1b1840] dark:text-[#ecebff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>اختبر نفسك في الفصل</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onOpenKeys(selectedSubject, activeChapterObj.groupTitle)
                  }
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs font-medium text-[#1b1840] dark:text-[#ecebff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>مفاتيح الحل</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onOpenLaws(selectedSubject, activeChapterObj.groupTitle)
                  }
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs font-medium text-[#1b1840] dark:text-[#ecebff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>القوانين</span>
                </button>
              </div>

              {genError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 text-xs sm:text-sm text-[#c23a5a] dark:text-[#ff7a97] font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{genError}</span>
                </div>
              )}
            </div>
          )}

          {displayedChapters.length === 0 ? (
            <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-6 text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              مفيش أفكار مطابقة لفلتر البحث أو السنة المختارة. جرّب «كل السنين» أو امسح كلمة البحث.
            </div>
          ) : (
            displayedChapters.map((ch) => (
              <div key={ch.groupTitle} className="space-y-4">
                {selectedChapter === '__all__' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <h4 className="text-sm sm:text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                      {ch.groupTitle}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setSelectedChapter(ch.groupTitle)}
                      className="text-xs font-medium text-[#4b3fe0] dark:text-[#8c82ff] hover:underline cursor-pointer"
                    >
                      فتح الفصل منفرداً
                    </button>
                  </div>
                )}

                {ch.filteredIdeas.length === 0 ? (
                  <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 text-sm text-[#625f8c] dark:text-[#a3a0cf]">
                    مفيش أفكار مطابقة لهذا الفلتر في «{ch.groupTitle}». يمكنك تغيير فلتر السنة أو الضغط على «استخراج أفكار امتحانات إضافية».
                  </div>
                ) : (
                  ch.filteredIdeas.map((idea, idx) => {
                    const isMastered = Boolean(masteredMap[idea.id]);
                    const isAnswerOpen = Boolean(revealedAnswers[idea.id]);

                    return (
                      <article
                        key={idea.id}
                        className={`bg-white dark:bg-[#1a1740] border rounded-xl p-5 sm:p-6 space-y-4 transition-colors ${
                          isMastered
                            ? 'border-[#1f8f6a]/50 dark:border-[#4fd1a1]/50'
                            : 'border-[#dcd9f2] dark:border-[#2d2a5c]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-2 min-w-0 flex-1">
                            <h4 className="text-base sm:text-lg font-bold text-[#1b1840] dark:text-[#ecebff] leading-snug tabular-nums">
                              {String(idx + 1).padStart(2, '0')}. {idea.title}
                            </h4>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {idea.years.map((yr) => (
                                <span
                                  key={yr}
                                  className="px-2 py-0.5 rounded-md border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] text-[11px] font-medium text-[#4b3fe0] dark:text-[#8c82ff]"
                                >
                                  {yr}
                                </span>
                              ))}
                              {idea.isAiGenerated && (
                                <span className="px-2 py-0.5 rounded-md border border-[#4b3fe0]/30 dark:border-[#8c82ff]/30 bg-[#4b3fe0]/5 dark:bg-[#8c82ff]/10 text-[11px] font-medium text-[#4b3fe0] dark:text-[#8c82ff]">
                                  فكرة إضافية مستخرجة
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleMastered(idea.id)}
                              aria-pressed={isMastered}
                              className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                isMastered
                                  ? 'bg-[#1f8f6a] dark:bg-[#4fd1a1] text-white dark:text-[#110f2a] border-[#1f8f6a] dark:border-[#4fd1a1]'
                                  : 'border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf] hover:border-[#1f8f6a] dark:hover:border-[#4fd1a1]'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{isMastered ? 'تم الإتقان' : 'علّم كـ متقنة'}</span>
                            </button>

                            {idea.isAiGenerated && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteAiIdea(ch.groupTitle, idea.id)
                                }
                                aria-label={`حذف ${idea.title}`}
                                className="p-2 rounded-lg text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#c23a5a] dark:hover:text-[#ff7a97] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2.5 text-sm leading-relaxed">
                          <div>
                            <span className="font-bold text-[#4b3fe0] dark:text-[#8c82ff]">
                              شكل الفكرة في الامتحانات:{' '}
                            </span>
                            <span className="text-[#1b1840] dark:text-[#ecebff]">
                              {idea.ideaPattern}
                            </span>
                          </div>

                          <div>
                            <span className="font-bold text-[#1b1840] dark:text-[#ecebff]">
                              مفتاح وطريقة الحل:{' '}
                            </span>
                            <span className="text-[#1b1840] dark:text-[#ecebff]">
                              {idea.solutionKey}
                            </span>
                          </div>

                          {idea.trap && (
                            <div className="rounded-lg bg-[#f4f3fb] dark:bg-[#110f2a] p-3 text-xs sm:text-sm">
                              <span className="font-bold text-[#c23a5a] dark:text-[#ff7a97]">
                                الفخ المعتاد في الامتحان:{' '}
                              </span>
                              <span className="text-[#1b1840] dark:text-[#ecebff]">
                                {idea.trap}
                              </span>
                            </div>
                          )}
                        </div>

                        {idea.sampleQuestion && (
                          <div className="pt-3 border-t border-[#dcd9f2] dark:border-[#2d2a5c] space-y-2.5">
                            <div className="text-xs font-bold text-[#625f8c] dark:text-[#a3a0cf]">
                              نموذج سؤال على الفكرة:
                            </div>
                            <p className="text-sm font-medium text-[#1b1840] dark:text-[#ecebff] leading-relaxed whitespace-pre-wrap">
                              {idea.sampleQuestion}
                            </p>

                            <div>
                              <button
                                type="button"
                                onClick={() => toggleAnswer(idea.id)}
                                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 cursor-pointer transition-colors"
                              >
                                {isAnswerOpen ? (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>إخفاء الإجابة النموذجية</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>إظهار الإجابة النموذجية</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {isAnswerOpen && idea.sampleAnswer && (
                              <div className="rounded-lg bg-[#1f8f6a]/10 dark:bg-[#4fd1a1]/10 border border-[#1f8f6a]/30 dark:border-[#4fd1a1]/30 p-3.5 text-sm text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap leading-relaxed">
                                <span className="font-bold text-[#1f8f6a] dark:text-[#4fd1a1]">
                                  الإجابة النموذجية:{' '}
                                </span>
                                {idea.sampleAnswer}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
