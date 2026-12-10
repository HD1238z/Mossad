import { useState, useRef, useMemo, useEffect } from 'react';
import { AlertCircle, ArrowLeft, BookOpen, KeyRound, Trash2 } from 'lucide-react';
import { callAiJson, formatAiErrorArabic, SYS_PROMPT } from '../lib/ai';
import {
  getSubjectsForTrack,
  isSubjectAllowedForTrack,
  TRACK_LABELS,
} from '../lib/progressStorage';
import type {
  ImageAttachment,
  LessonKeysResult,
  LessonMindMap,
  StudyTrack,
  VisualDiagram,
} from '../types';
import { CurriculumPicker } from './CurriculumPicker';
import { ImageUploadBox } from './ImageUploadBox';
import { MindMapCanvas, VisualDiagramCard } from './LessonVisuals';

const KEYS_STORAGE_KEY = 'cap1_lesson_keys';

function loadSavedKeys(): LessonKeysResult[] {
  try {
    const raw = localStorage.getItem(KEYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LessonKeysResult[]) : [];
  } catch {
    return [];
  }
}

function saveKeysList(list: LessonKeysResult[]): void {
  try {
    localStorage.setItem(KEYS_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

function buildFallbackMindMap(result: LessonKeysResult): LessonMindMap {
  return {
    center: result.lesson,
    branches: result.keys.slice(0, 6).map((k) => ({
      title: k.title,
      subnodes: [
        k.whenToUse,
        k.steps,
        k.trap ? `فخ: ${k.trap}` : '',
      ].filter(Boolean),
    })),
  };
}

function buildFallbackDiagrams(result: LessonKeysResult): VisualDiagram[] {
  if (result.keys.length === 0) return [];
  return [
    {
      title: `مسار الحل السريع — ${result.lesson}`,
      kind: 'flow',
      caption: 'تسلسل استخدام مفاتيح الحل في أسئلة الدرس.',
      nodes: result.keys.slice(0, 4).map((k) => ({
        label: k.title,
        detail: k.whenToUse,
      })),
    },
  ];
}

interface LessonKeysPanelProps {
  track: StudyTrack;
  onStartQuizForLesson: (subject: string, lesson: string) => void;
  prefill?: { subject: string; lesson: string; nonce: number } | null;
}

export function LessonKeysPanel({
  track,
  onStartQuizForLesson,
  prefill,
}: LessonKeysPanelProps) {
  const quickSubjects = useMemo(() => getSubjectsForTrack(track), [track]);
  const [subject, setSubject] = useState(() =>
    track === 'math' ? 'رياضيات' : 'أحياء',
  );
  const [lesson, setLesson] = useState('');
  const [lessonImages, setLessonImages] = useState<ImageAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<LessonKeysResult[]>(() => loadSavedKeys());
  const visibleSavedList = useMemo(
    () => savedList.filter((item) => isSubjectAllowedForTrack(item.subject, track)),
    [savedList, track],
  );
  const [currentResult, setCurrentResult] = useState<LessonKeysResult | null>(() => {
    const existing = loadSavedKeys().filter((item) =>
      isSubjectAllowedForTrack(item.subject, track),
    );
    return existing.length > 0 ? existing[0] : null;
  });
  const [highlightedKeyIndex, setHighlightedKeyIndex] = useState<number | null>(null);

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
  const keyCardRefs = useRef<Array<HTMLElement | null>>([]);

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

  const activeDiagrams = useMemo(() => {
    if (!currentResult) return [];
    if (
      Array.isArray(currentResult.visualDiagrams) &&
      currentResult.visualDiagrams.length > 0
    ) {
      return currentResult.visualDiagrams;
    }
    return buildFallbackDiagrams(currentResult);
  }, [currentResult]);

  const handleGenerate = async () => {
    const trimmedSubject = subject.trim();
    const trimmedLesson = lesson.trim();

    if (!trimmedSubject) {
      subjectRef.current?.focus();
      return;
    }
    if (!trimmedLesson && lessonImages.length === 0) {
      lessonRef.current?.focus();
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setHighlightedKeyIndex(null);

    try {
      const hasImages = lessonImages.length > 0;
      const targetScope = trimmedLesson
        ? `درس "${trimmedLesson}"`
        : 'المحتوى والأسئلة الموجودة في الصور المرفقة';

      const imageGuidance = hasImages
        ? `\nمهم جداً: الطالب رفع ${lessonImages.length} صورة (صفحات كتاب أو ملخص أو مسائل/رسومات). اقرأ كل النصوص والمعادلات والرسوم والبيانات في الصور المرفقة بدقة واستخرج منها كل مفاتيح الحل والأفكار الامتحانية.`
        : '';

      const prompt = `${SYS_PROMPT}
انت خبير منهج الثانوية العامة المصرية (الصف الثالث الثانوي — شعبة ${TRACK_LABELS[track]}، المنهج المطور 2026-2027) في مادة "${trimmedSubject}".
المطلوب: جمع كل "مفاتيح الحل" والأفكار الامتحانية المرتبطة بـ ${targetScope} بالكامل حسب كتاب الوزارة المصري ونمط أسئلة آخر السنة، ومعاها خريطة ذهنية ورسوم توضيحية تشرح مفاتيح الحل مباشرة.${imageGuidance}

اكتب كل مفاتيح الحل الخاصة بالدرس ده من غير اختصار مخل، بحيث الطالب لو ذاكرهم وفهمهم يعرف يتعامل مع كل أفكار المسائل والأسئلة الصعبة والفخاخ في النقطة دي.
رد بـ JSON فقط بدون أي نص تاني بالصيغة دي:
{
  "detectedLesson": "عنوان الدرس المناسب باختصار (خصوصاً لو الطالب رفع صور من غير ما يكتب اسم الدرس)",
  "overview": "ملخص مركز لفكرة الدرس ووزنه في الامتحان في سطرين أو تلاتة",
  "mindMap": {
    "center": "عنوان الدرس باختصار",
    "branches": [
      {
        "title": "اسم مفتاح الحل (قصير وواضح)",
        "subnodes": ["متى نستخدمه باختصار", "القاعدة أو خطوة الحل", "الفخ أو الملاحظة"]
      }
    ]
  },
  "visualDiagrams": [
    {
      "title": "عنوان الرسم التوضيحي لمفتاح أو فكرة أساسية",
      "kind": "flow أو comparison أو cycle أو relation",
      "caption": "جملة واحدة تشرح الرسم التوضيحي",
      "nodes": [
        { "label": "عنوان الخطوة أو العنصر (قصير)", "detail": "الشرح المختصر أو القانون" }
      ]
    }
  ],
  "keys": [
    {
      "title": "اسم مفتاح الحل أو الفكرة",
      "whenToUse": "إمتى تعرف إن المسألة عايزة المفتاح ده (العلامة أو الكلمة المفتاحية)",
      "steps": "طريقة الحل أو القاعدة المباشرة خطوة بخطوة",
      "trap": "أشهر فخ في امتحانات ثالثة ثانوي في النقطة دي وإزاي تتفاداه"
    }
  ],
  "formulas": ["أهم قانون أو معادلة أو قاعدة لغوية أو علاقة طردية/عكسية في الدرس مع وحدة القياس أو الشرط"],
  "quickChecklist": ["نقطة مراجعة سريعة لازم تتأكد منها قبل ما تختار الإجابة"]
}
مهم: في visualDiagrams اعمل رسمين أو تلاتة متنوعين (flow لخطوات الحل، comparison لو في مقارنة بين حالتين بـ 2 nodes، cycle لو في دورة أو تفاعل متسلسل بـ 3-4 nodes، relation للعلاقات). وفي mindMap خلي كل title و subnode مختصر جداً عشان يبان بوضوح في الخريطة الذهنية.`;

      const raw = await callAiJson<
        Omit<LessonKeysResult, 'id' | 'subject' | 'lesson'> & {
          detectedLesson?: string;
        }
      >(prompt, hasImages ? lessonImages : undefined);

      if (!raw || !Array.isArray(raw.keys) || raw.keys.length === 0) {
        throw new Error('لم يتم استلام مفاتيح حل صالحة');
      }

      const resolvedLesson =
        trimmedLesson ||
        (typeof raw.detectedLesson === 'string' && raw.detectedLesson.trim()) ||
        `تحليل صور (${trimmedSubject})`;

      const newEntry: LessonKeysResult = {
        id: Date.now(),
        subject: trimmedSubject,
        lesson: resolvedLesson,
        overview: raw.overview || '',
        keys: raw.keys,
        formulas: Array.isArray(raw.formulas) ? raw.formulas : [],
        quickChecklist: Array.isArray(raw.quickChecklist) ? raw.quickChecklist : [],
        mindMap: raw.mindMap,
        visualDiagrams: Array.isArray(raw.visualDiagrams) ? raw.visualDiagrams : [],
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
        const updated = [newEntry, ...filtered].slice(0, 12);
        saveKeysList(updated);
        return updated;
      });
    } catch (err: unknown) {
      setErrorMsg(
        formatAiErrorArabic(
          err,
          'تعذّر استخراج مفاتيح الحل. تأكد من اسم المادة والدرس وجرّب تاني.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSaved = (id: number) => {
    setSavedList((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      saveKeysList(updated);
      if (currentResult?.id === id) {
        setCurrentResult(updated[0] ?? null);
      }
      return updated;
    });
  };

  const handleSelectMindMapBranch = (index: number) => {
    if (!currentResult || index >= currentResult.keys.length) return;
    setHighlightedKeyIndex(index);
    const el = keyCardRefs.current[index];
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
              مفاتيح حل الدرس · منهج 3 ثانوي علمي مصري
            </h2>
            <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              اختر المادة وعنوان الدرس من منهج الصف الثالث الثانوي العلمي (علمي علوم وعلمي رياضة) وهات كل مفاتيح الحل مع خريطة ذهنية ورسوم توضيحية.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="keys-subject"
                className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
              >
                المادة
              </label>
              <input
                ref={subjectRef}
                id="keys-subject"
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
                htmlFor="keys-lesson"
                className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
              >
                عنوان الدرس (منهج ثالثة ثانوي)
              </label>
              <input
                ref={lessonRef}
                id="keys-lesson"
                type="text"
                value={lesson}
                onChange={(e) => setLesson(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) {
                    void handleGenerate();
                  }
                }}
                disabled={loading}
                placeholder="مثال: قانون كيرشوف أو الحث الكهرومغناطيسي أو التكاثر في الإنسان"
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

          <div className="pt-2 border-t border-[#dcd9f2] dark:border-[#2d2a5c]">
            <ImageUploadBox
              id="keys-lesson-images"
              label="خانة رفع الصور (صفحة درس / ملخص / سؤال)"
              hint="ارفع صورة صفحة من الكتاب أو المذكرة أو صورة سؤال (أو الصقها بـ Ctrl+V) لاستخراج مفاتيح الحل والخريطة الذهنية منها."
              images={lessonImages}
              onChange={setLessonImages}
              disabled={loading}
            />
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={loading}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>
                {loading
                  ? lessonImages.length > 0
                    ? 'بحلّل الصور وبجهّز المفاتيح والخريطة الذهنية…'
                    : 'بجمّع المفاتيح والخريطة الذهنية…'
                  : lessonImages.length > 0
                    ? 'استخراج مفاتيح الحل من الصور والدرس'
                    : 'هات مفاتيح الحل بالخريطة والصور'}
              </span>
            </button>

            {lessonImages.length > 0 && !loading && (
              <button
                type="button"
                onClick={() => setLessonImages([])}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs sm:text-sm font-medium text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                مسح الصور المرفوعة
              </button>
            )}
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
            {lessonImages.length > 0
              ? 'براجع الصور المرفقة ومنهج ثالثة ثانوي وبجهّزلك كل مفاتيح الحل والخريطة الذهنية والرسوم التوضيحية…'
              : `براجع منهج ثالثة ثانوي وبجهّزلك كل مفاتيح الحل والخريطة الذهنية والرسوم التوضيحية لدرس «${lesson.trim()}»…`}
          </div>
        )}

        {!loading && currentResult && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                    <span>ثالثة ثانوي · مصر</span>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span>{currentResult.subject}</span>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span>{currentResult.keys.length} مفتاح حل</span>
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

              {currentResult.overview && (
                <p className="text-sm sm:text-base text-[#1b1840] dark:text-[#ecebff] leading-relaxed">
                  {currentResult.overview}
                </p>
              )}
            </div>

            {activeMindMap && (
              <MindMapCanvas
                mindMap={activeMindMap}
                lessonTitle={currentResult.lesson}
                onSelectBranch={handleSelectMindMapBranch}
              />
            )}

            {activeDiagrams.length > 0 && (
              <div className="space-y-4">
                {activeDiagrams.map((diagram, dIdx) => (
                  <VisualDiagramCard key={dIdx} diagram={diagram} index={dIdx} />
                ))}
              </div>
            )}

            <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
              {currentResult.keys.map((item, idx) => {
                const isHighlighted = highlightedKeyIndex === idx;
                return (
                  <article
                    key={idx}
                    ref={(el) => {
                      keyCardRefs.current[idx] = el;
                    }}
                    className={`p-5 sm:p-6 space-y-3 transition-colors ${
                      isHighlighted
                        ? 'bg-[#4b3fe0]/5 dark:bg-[#8c82ff]/10'
                        : ''
                    }`}
                  >
                    <h4 className="text-base sm:text-lg font-bold text-[#1b1840] dark:text-[#ecebff] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}. {item.title}
                    </h4>

                    <div className="space-y-2.5 text-sm sm:text-base leading-relaxed">
                      <div>
                        <span className="font-bold text-[#4b3fe0] dark:text-[#8c82ff]">
                          إمتى تستخدمه:{' '}
                        </span>
                        <span className="text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                          {item.whenToUse}
                        </span>
                      </div>

                      <div>
                        <span className="font-bold text-[#1b1840] dark:text-[#ecebff]">
                          طريقة الحل:{' '}
                        </span>
                        <span className="text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                          {item.steps}
                        </span>
                      </div>

                      {item.trap && (
                        <div className="rounded-lg bg-[#f4f3fb] dark:bg-[#110f2a] p-3 text-sm">
                          <span className="font-bold text-[#c23a5a] dark:text-[#ff7a97]">
                            فخ الامتحان:{' '}
                          </span>
                          <span className="text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                            {item.trap}
                          </span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {(currentResult.formulas.length > 0 ||
              currentResult.quickChecklist.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {currentResult.formulas.length > 0 && (
                  <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 space-y-3">
                    <h4 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                      أهم القوانين والعلاقات
                    </h4>
                    <ul className="space-y-2 text-sm text-[#1b1840] dark:text-[#ecebff]">
                      {currentResult.formulas.map((f, i) => (
                        <li
                          key={i}
                          className="pb-2 border-b border-[#dcd9f2] dark:border-[#2d2a5c] last:border-b-0 last:pb-0 whitespace-pre-wrap"
                        >
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {currentResult.quickChecklist.length > 0 && (
                  <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 space-y-3">
                    <h4 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
                      تأكد قبل ما تختار الإجابة
                    </h4>
                    <ul className="space-y-2 text-sm text-[#1b1840] dark:text-[#ecebff]">
                      {currentResult.quickChecklist.map((c, i) => (
                        <li
                          key={i}
                          className="pb-2 border-b border-[#dcd9f2] dark:border-[#2d2a5c] last:border-b-0 last:pb-0 whitespace-pre-wrap"
                        >
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="lg:col-span-4 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#4b3fe0] dark:text-[#8c82ff]" aria-hidden="true" />
          <h3 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
            الدروس المحفوظة
          </h3>
        </div>

        {visibleSavedList.length === 0 ? (
          <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            أي درس تجيب مفاتيحه هيتحفظ هنا مع خريطته الذهنية على جهازك عشان ترجعله في المراجعة النهائية بضغطة واحدة.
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
                      setHighlightedKeyIndex(null);
                    }}
                    className={`text-right flex-1 cursor-pointer transition-colors ${
                      isSelected
                        ? 'text-[#4b3fe0] dark:text-[#8c82ff] font-bold'
                        : 'text-[#1b1840] dark:text-[#ecebff] hover:text-[#4b3fe0] dark:hover:text-[#8c82ff]'
                    }`}
                  >
                    <div className="text-sm truncate">{item.lesson}</div>
                    <div className="text-xs text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
                      {item.subject} · {item.keys.length} مفتاح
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
