import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookMarked,
  Scale,
  Trash2,
} from 'lucide-react';
import { callAiJson, formatAiErrorArabic, SYS_PROMPT } from '../lib/ai';
import {
  getSubjectsForTrack,
  isSubjectAllowedForTrack,
  TRACK_LABELS,
} from '../lib/progressStorage';
import type { LessonLawsResult, LessonMindMap, StudyTrack } from '../types';
import { CurriculumPicker } from './CurriculumPicker';
import { MindMapCanvas, VisualDiagramCard } from './LessonVisuals';

const LAWS_STORAGE_KEY = 'cap1_lesson_laws_v1';

function loadSavedLaws(): LessonLawsResult[] {
  try {
    const raw = localStorage.getItem(LAWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LessonLawsResult[]) : [];
  } catch {
    return [];
  }
}

function saveLawsList(list: LessonLawsResult[]): void {
  try {
    localStorage.setItem(LAWS_STORAGE_KEY, JSON.stringify(list.slice(0, 15)));
  } catch {
    // Ignore storage quota errors
  }
}

function buildFallbackMindMap(result: LessonLawsResult): LessonMindMap {
  return {
    center: result.lesson,
    branches: result.laws.slice(0, 6).map((l) => ({
      title: l.name,
      subnodes: [l.formula, l.whenUsed, l.ratiosAndTricks].filter(Boolean),
    })),
  };
}

interface LessonLawsPanelProps {
  track: StudyTrack;
  onStartQuizForLesson: (subject: string, lesson: string) => void;
  prefill?: { subject: string; lesson: string; nonce: number } | null;
}

export function LessonLawsPanel({
  track,
  onStartQuizForLesson,
  prefill,
}: LessonLawsPanelProps) {
  const quickSubjects = useMemo(() => getSubjectsForTrack(track), [track]);
  const [subject, setSubject] = useState('فيزياء');
  const [lesson, setLesson] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<LessonLawsResult[]>(() => loadSavedLaws());
  const visibleSavedList = useMemo(
    () => savedList.filter((item) => isSubjectAllowedForTrack(item.subject, track)),
    [savedList, track],
  );
  const [currentResult, setCurrentResult] = useState<LessonLawsResult | null>(() => {
    const existing = loadSavedLaws().filter((item) =>
      isSubjectAllowedForTrack(item.subject, track),
    );
    return existing.length > 0 ? existing[0] : null;
  });
  const [highlightedLawIdx, setHighlightedLawIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!isSubjectAllowedForTrack(subject, track)) {
      setSubject(quickSubjects[0] ?? 'فيزياء');
      setLesson('');
    }
    if (currentResult && !isSubjectAllowedForTrack(currentResult.subject, track)) {
      setCurrentResult(visibleSavedList[0] ?? null);
    }
  }, [track, subject, quickSubjects, currentResult, visibleSavedList]);

  useEffect(() => {
    if (!prefill) return;
    setSubject(prefill.subject);
    setLesson(prefill.lesson);
  }, [prefill]);

  const subjectRef = useRef<HTMLInputElement>(null);
  const lessonRef = useRef<HTMLInputElement>(null);
  const lawCardRefs = useRef<Array<HTMLElement | null>>([]);

  const activeMindMap = useMemo(() => {
    if (!currentResult) return null;
    if (
      currentResult.mindMap &&
      Array.isArray(currentResult.mindMap.branches) &&
      currentResult.mindMap.branches.length > 0
    ) {
      return currentResult.mindMap;
    }
    return buildFallbackMindMap(currentResult);
  }, [currentResult]);

  const handleGenerate = async () => {
    const trimmedSubject = subject.trim();
    const trimmedLesson = lesson.trim();

    if (!trimmedSubject) {
      subjectRef.current?.focus();
      return;
    }
    if (!trimmedLesson) {
      lessonRef.current?.focus();
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setHighlightedLawIdx(null);

    try {
      const prompt = `${SYS_PROMPT}
انت أستاذ خبير في منهج الصف الثالث الثانوي المصري (شعبة ${TRACK_LABELS[track]} — المنهج المطور 2026-2027) لمادة "${trimmedSubject}".
المطلوب: استخراج كل **القوانين والقواعد والمعادلات** الخاصة بدرس "${trimmedLesson}" بالكامل مع **خريطة ذهنية** تربط قوانين الدرس ببعضها.
- لو المادة علمية (فيزياء، كيمياء، أحياء وعلوم الأرض، رياضيات بحتة وتطبيقية): اكتب كل القوانين الرياضية، المعادلات الكيميائية أو الحيوية، العلاقات الطردية والعكسية، وحدات القياس، والتحويلات والثوابت الخاصة بالدرس.
- لو المادة لغوية (عربي، إنجليزي): اكتب كل القواعد النحوية/البلاغية/الأدبية أو قواعد الجرامر، الصيغ (Form)، الكلمات الدالة، وشروط الإعمال والاستثناءات الخاصة بالدرس.

رد بـ JSON فقط بدون أي نص تاني بالصيغة دي:
{
  "summary": "نظرة عامة على قوانين أو قواعد الدرس وأهميتها في الامتحان في سطرين",
  "mindMap": {
    "center": "قوانين: عنوان الدرس باختصار",
    "branches": [
      {
        "title": "اسم القانون أو القاعدة (مختصر)",
        "subnodes": ["الصيغة أو القاعدة باختصار", "الشرط أو الوحدة", "العلاقة أو التنبيه"]
      }
    ]
  },
  "visualDiagram": {
    "title": "مخطط ربط قوانين / قواعد الدرس",
    "kind": "relation أو flow أو comparison أو cycle",
    "caption": "جملة واحدة تلخص العلاقة بين قوانين الدرس",
    "nodes": [
      { "label": "اسم القانون أو العامل", "detail": "الصيغة أو العلاقة الطردية/العكسية باختصار" }
    ]
  },
  "laws": [
    {
      "name": "اسم القانون أو القاعدة",
      "formula": "الصيغة الرياضية أو المعادلة أو القاعدة الأساسية بوضوح",
      "variables": "دلالة كل رمز ووحدة قياسه أو أركان القاعدة",
      "whenUsed": "متى نستخدمه وشروط تطبيقه في المسائل والأسئلة",
      "ratiosAndTricks": "العلاقات الطردية والعكسية، النسب، أو استثناءات وتريكات الامتحان"
    }
  ],
  "conversionsAndNotes": [
    "تحويل مهم أو ثابت أو ملحوظة لا غنى عنها في مسائل الدرس"
  ]
}`;

      const raw = await callAiJson<Omit<LessonLawsResult, 'id' | 'subject' | 'lesson'>>(
        prompt,
      );

      if (!raw || !Array.isArray(raw.laws) || raw.laws.length === 0) {
        throw new Error('لم يتم استلام قوانين صالحة');
      }

      const newEntry: LessonLawsResult = {
        id: Date.now(),
        subject: trimmedSubject,
        lesson: trimmedLesson,
        summary: raw.summary || '',
        laws: raw.laws,
        conversionsAndNotes: Array.isArray(raw.conversionsAndNotes)
          ? raw.conversionsAndNotes
          : [],
        mindMap: raw.mindMap ?? {
          center: trimmedLesson,
          branches: [],
        },
        visualDiagram: raw.visualDiagram,
      };

      setCurrentResult(newEntry);
      setSavedList((prev) => {
        const filtered = prev.filter(
          (item) =>
            !(
              item.subject === newEntry.subject &&
              item.lesson === newEntry.lesson
            ),
        );
        const updated = [newEntry, ...filtered].slice(0, 15);
        saveLawsList(updated);
        return updated;
      });
    } catch (err: unknown) {
      setErrorMsg(
        formatAiErrorArabic(
          err,
          'تعذّر استخراج القوانين والخريطة الذهنية. تأكد من اسم المادة والدرس وجرّب تاني.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSaved = (id: number) => {
    setSavedList((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      saveLawsList(updated);
      if (currentResult?.id === id) {
        setCurrentResult(updated[0] ?? null);
      }
      return updated;
    });
  };

  const handleSelectBranch = (index: number) => {
    if (!currentResult || index >= currentResult.laws.length) return;
    setHighlightedLawIdx(index);
    const el = lawCardRefs.current[index];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 space-y-6">
        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
              قوانين وقواعد كل درس · منهج 3 ثانوي علمي مصري
            </h2>
            <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              اختر المادة والدرس من منهج الصف الثالث الثانوي العلمي وهات كل القوانين أو القواعد والتحويلات وخريطتها الذهنية في مكان واحد.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="laws-subject"
                className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
              >
                المادة
              </label>
              <input
                ref={subjectRef}
                id="laws-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) {
                    if (!lesson.trim()) {
                      lessonRef.current?.focus();
                    } else {
                      void handleGenerate();
                    }
                  }
                }}
                disabled={loading}
                placeholder="مثال: فيزياء"
                className="w-full min-h-[44px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3.5 py-2 text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="laws-lesson"
                className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
              >
                عنوان الدرس
              </label>
              <input
                ref={lessonRef}
                id="laws-lesson"
                type="text"
                value={lesson}
                onChange={(e) => setLesson(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) {
                    void handleGenerate();
                  }
                }}
                disabled={loading}
                placeholder="اختر الدرس من القائمة أو اكتبه هنا…"
                className="w-full min-h-[44px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3.5 py-2 text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs text-[#625f8c] dark:text-[#a3a0cf] ml-1">
              اختيار سريع للمادة:
            </span>
            {quickSubjects.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSubject(s);
                  if (!lesson.trim()) {
                    lessonRef.current?.focus();
                  }
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  subject.trim() === s
                    ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a]'
                    : 'bg-[#f4f3fb] dark:bg-[#110f2a] text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <CurriculumPicker
            subject={subject}
            currentLesson={lesson}
            disabled={loading}
            onSelectLesson={(selectedLesson) => setLesson(selectedLesson)}
          />

          <div className="pt-1">
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={loading}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
            >
              <Scale className="w-4 h-4" aria-hidden="true" />
              <span>
                {loading
                  ? 'بجهّز القوانين والخريطة الذهنية…'
                  : 'اعرض القوانين والخريطة الذهنية'}
              </span>
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 text-sm text-[#c23a5a] dark:text-[#ff7a97] font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {loading && (
          <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-6 text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            بجمّع كل القوانين والقواعد والمعادلات والخريطة الذهنية لدرس «{lesson.trim()}»…
          </div>
        )}

        {!loading && currentResult && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                    <span>قوانين وقواعد ثالثة ثانوي</span>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span>{currentResult.subject}</span>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span>{currentResult.laws.length} قانون / قاعدة</span>
                  </div>
                  <h3 className="text-xl font-bold text-[#1b1840] dark:text-[#ecebff]">
                    {currentResult.lesson}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onStartQuizForLesson(currentResult.subject, currentResult.lesson)
                  }
                  className="min-h-[40px] px-4 py-2 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <span>اختبر نفسك في الدرس ده</span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {currentResult.summary && (
                <p className="text-sm sm:text-base text-[#1b1840] dark:text-[#ecebff] leading-relaxed">
                  {currentResult.summary}
                </p>
              )}
            </div>

            {activeMindMap && (
              <MindMapCanvas
                mindMap={activeMindMap}
                lessonTitle={currentResult.lesson}
                onSelectBranch={handleSelectBranch}
              />
            )}

            {currentResult.visualDiagram &&
              currentResult.visualDiagram.nodes?.length > 0 && (
                <VisualDiagramCard
                  diagram={currentResult.visualDiagram}
                  index={0}
                />
              )}

            <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
              {currentResult.laws.map((law, idx) => {
                const isHighlighted = highlightedLawIdx === idx;
                return (
                  <article
                    key={idx}
                    ref={(el) => {
                      lawCardRefs.current[idx] = el;
                    }}
                    className={`p-5 sm:p-6 space-y-3 transition-colors ${
                      isHighlighted
                        ? 'bg-[#4b3fe0]/5 dark:bg-[#8c82ff]/10'
                        : ''
                    }`}
                  >
                    <h4 className="text-base sm:text-lg font-bold text-[#1b1840] dark:text-[#ecebff] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}. {law.name}
                    </h4>

                    <div
                      dir="auto"
                      className="rounded-lg bg-[#f4f3fb] dark:bg-[#110f2a] border border-[#dcd9f2] dark:border-[#2d2a5c] px-4 py-3 text-base sm:text-lg font-bold text-[#4b3fe0] dark:text-[#8c82ff] font-mono-tabular whitespace-pre-wrap"
                    >
                      {law.formula}
                    </div>

                    <div className="space-y-2 text-sm sm:text-base leading-relaxed">
                      {law.variables && (
                        <div>
                          <span className="font-bold text-[#1b1840] dark:text-[#ecebff]">
                            الرموز والوحدات / الأركان:{' '}
                          </span>
                          <span className="text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                            {law.variables}
                          </span>
                        </div>
                      )}

                      {law.whenUsed && (
                        <div>
                          <span className="font-bold text-[#1b1840] dark:text-[#ecebff]">
                            متى يُستخدم:{' '}
                          </span>
                          <span className="text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                            {law.whenUsed}
                          </span>
                        </div>
                      )}

                      {law.ratiosAndTricks && (
                        <div className="rounded-lg bg-[#f8f7fd] dark:bg-[#110f2a] p-3 text-sm">
                          <span className="font-bold text-[#c23a5a] dark:text-[#ff7a97]">
                            العلاقات والتنبيهات:{' '}
                          </span>
                          <span className="text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                            {law.ratiosAndTricks}
                          </span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {currentResult.conversionsAndNotes.length > 0 && (
              <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-3">
                <h4 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                  تحويلات وثوابت وملاحظات سريعة
                </h4>
                <ul className="space-y-2 text-sm text-[#1b1840] dark:text-[#ecebff]">
                  {currentResult.conversionsAndNotes.map((note, idx) => (
                    <li
                      key={idx}
                      className="pb-2 border-b border-[#dcd9f2] dark:border-[#2d2a5c] last:border-b-0 last:pb-0 whitespace-pre-wrap"
                    >
                      {note}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="lg:col-span-4 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BookMarked
            className="w-4 h-4 text-[#4b3fe0] dark:text-[#8c82ff]"
            aria-hidden="true"
          />
          <h3 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
            دفتر القوانين المحفوظ
          </h3>
        </div>

        {visibleSavedList.length === 0 ? (
          <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            أي درس تطلع قوانينه وخريطته الذهنية هيتحفظ هنا على جهازك عشان تراجعه في ثانية قبل الامتحان.
          </p>
        ) : (
          <div className="divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
            {visibleSavedList.map((item) => {
              const isSelected = currentResult?.id === item.id;
              return (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentResult(item);
                      setSubject(item.subject);
                      setLesson(item.lesson);
                      setHighlightedLawIdx(null);
                    }}
                    className={`text-right flex-1 cursor-pointer transition-colors ${
                      isSelected
                        ? 'text-[#4b3fe0] dark:text-[#8c82ff] font-bold'
                        : 'text-[#1b1840] dark:text-[#ecebff] hover:text-[#4b3fe0] dark:hover:text-[#8c82ff]'
                    }`}
                  >
                    <div className="text-sm truncate">{item.lesson}</div>
                    <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                      {item.subject} · {item.laws.length} قانون
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(item.id)}
                    aria-label={`حذف ${item.lesson}`}
                    className="p-2 text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#c23a5a] dark:hover:text-[#ff7a97] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}
