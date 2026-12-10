import { useState, useRef, useEffect } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react';
import { callAiJson, formatAiErrorArabic, SYS_PROMPT } from '../lib/ai';
import { getSubjectsForTrack, TRACK_LABELS } from '../lib/progressStorage';
import type {
  GradeResult,
  LoggedError,
  QuizQuestion,
  StudyTrack,
  Subject,
} from '../types';
import { CurriculumPicker } from './CurriculumPicker';

interface QuizSession {
  subj: Subject;
  lesson: string;
  qs: QuizQuestion[];
  index: number;
  okCount: number;
}

interface QuizPanelProps {
  track: StudyTrack;
  onLogError: (entry: LoggedError) => void;
  onGoToLog: () => void;
  prefill?: { subject: string; lesson: string; nonce: number } | null;
}

export function QuizPanel({
  track,
  onLogError,
  onGoToLog,
  prefill,
}: QuizPanelProps) {
  const allowedSubjects = getSubjectsForTrack(track);
  const [subj, setSubj] = useState<Subject>(() =>
    track === 'math' ? 'رياضيات' : 'كيمياء',
  );
  const [lesson, setLesson] = useState('');
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [session, setSession] = useState<QuizSession | null>(null);

  useEffect(() => {
    if (!allowedSubjects.includes(subj)) {
      setSubj(allowedSubjects[0] ?? 'كيمياء');
      setLesson('');
      setSession(null);
    }
  }, [track, allowedSubjects, subj]);

  useEffect(() => {
    if (!prefill) return;
    const matchedSubj = allowedSubjects.find((s) => s === prefill.subject);
    if (matchedSubj) {
      setSubj(matchedSubj);
    }
    setLesson(prefill.lesson);
  }, [prefill, allowedSubjects]);

  const [answer, setAnswer] = useState('');
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);

  const lessonInputRef = useRef<HTMLInputElement>(null);
  const answerInputRef = useRef<HTMLTextAreaElement>(null);

  const startQuiz = async () => {
    const trimmedLesson = lesson.trim();
    if (!trimmedLesson) {
      lessonInputRef.current?.focus();
      return;
    }

    setLoadingQuestions(true);
    setLoadError(null);
    setSession(null);
    setAnswer('');
    setGradeResult(null);
    setGradeError(null);

    try {
      const prompt = `${SYS_PROMPT}
انت ممتحن ثانوية عامة مصرية (الصف الثالث الثانوي — شعبة ${TRACK_LABELS[track]}، وفق المنهج المصري المطور 2026-2027 وكتاب الوزارة). مادة ${subj}، درس "${trimmedLesson}". اطلع 5 أسئلة تدريجية الصعوبة بنفس أسلوب امتحانات الثانوية العامة المصرية (نظام البابل شيت والفهم والتحليل)، والخامس يبقى سؤال فخ. رد بـ JSON فقط بدون أي نص تاني: [{"q":"السؤال","ideal":"الإجابة النموذجية باختصار"}]`;
      const qs = await callAiJson<QuizQuestion[]>(prompt);
      if (!Array.isArray(qs) || qs.length === 0) {
        throw new Error('لم يتم استلام أسئلة صالحة');
      }
      setSession({
        subj,
        lesson: trimmedLesson,
        qs,
        index: 0,
        okCount: 0,
      });
    } catch (err: unknown) {
      setLoadError(
        formatAiErrorArabic(
          err,
          'حصلت مشكلة في توليد الأسئلة. اضغط ابدأ تاني.',
        ),
      );
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleGrade = async () => {
    if (!session) return;
    const trimmedAnswer = answer.trim();
    if (!trimmedAnswer) {
      answerInputRef.current?.focus();
      return;
    }

    const currentQ = session.qs[session.index];
    setGrading(true);
    setGradeError(null);

    try {
      const prompt = `انت مصحح ثانوية عامة مصرية (الصف الثالث الثانوي العلمي، المنهج المطور 2026-2027)، مادة ${session.subj}، درس "${session.lesson}".
السؤال: ${currentQ.q}
الإجابة النموذجية: ${currentQ.ideal}
إجابة الطالب: ${trimmedAnswer}
رد بـ JSON فقط بدون أي نص تاني: {"ok":true أو false,"type":"فهم أو حساب أو سرعة أو نسيان (لو الإجابة صح اكتب -)","note":"جملة واحدة","rule":"القاعدة الصح في سطرين"}`;
      const result = await callAiJson<GradeResult>(prompt);
      setGradeResult(result);

      if (result.ok) {
        setSession((prev) => (prev ? { ...prev, okCount: prev.okCount + 1 } : prev));
      } else {
        onLogError({
          id: Date.now(),
          subj: session.subj,
          lesson: session.lesson,
          q: currentQ.q,
          mine: trimmedAnswer,
          type: result.type && result.type !== '-' ? result.type : 'فهم',
          rule: result.rule || currentQ.ideal,
        });
      }
    } catch (err: unknown) {
      setGradeError(
        formatAiErrorArabic(err, 'تعذّر التصحيح. اضغط صحّح تاني.'),
      );
    } finally {
      setGrading(false);
    }
  };

  const handleNext = () => {
    if (!session) return;
    setSession({ ...session, index: session.index + 1 });
    setAnswer('');
    setGradeResult(null);
    setGradeError(null);
  };

  const handleResetQuiz = () => {
    setSession(null);
    setAnswer('');
    setGradeResult(null);
    setGradeError(null);
    setLoadError(null);
  };

  const isFinished = session !== null && session.index >= session.qs.length;
  const currentQuestion =
    session !== null && !isFinished ? session.qs[session.index] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 space-y-6">
        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="subj"
                className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
              >
                المادة
              </label>
              <select
                id="subj"
                value={subj}
                onChange={(e) => setSubj(e.target.value as Subject)}
                disabled={loadingQuestions}
                className="w-full min-h-[44px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-[#1b1840] dark:text-[#ecebff] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              >
                {allowedSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="lesson"
                className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
              >
                الدرس
              </label>
              <input
                ref={lessonInputRef}
                id="lesson"
                type="text"
                value={lesson}
                onChange={(e) => setLesson(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loadingQuestions) {
                    void startQuiz();
                  }
                }}
                disabled={loadingQuestions}
                placeholder="مثال: توصيل المقاومات"
                className="w-full min-h-[44px] rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3 py-2 text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              />
            </div>
          </div>

          <div className="mt-3">
            <CurriculumPicker
              subject={subj}
              currentLesson={lesson}
              disabled={loadingQuestions}
              onSelectLesson={(selectedLesson) => setLesson(selectedLesson)}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void startQuiz()}
              disabled={loadingQuestions}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
            >
              {loadingQuestions ? 'بجهّز الأسئلة…' : 'ابدأ الاختبار (5 أسئلة)'}
            </button>

            {session && (
              <button
                type="button"
                onClick={handleResetQuiz}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>اختبار جديد</span>
              </button>
            )}
          </div>

          {loadError && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 text-sm text-[#c23a5a] dark:text-[#ff7a97] font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}
        </div>

        {loadingQuestions && (
          <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-6 text-[#625f8c] dark:text-[#a3a0cf]">
            بجهّز 5 أسئلة تدريجية على درس «{lesson.trim()}»…
          </div>
        )}

        {session && isFinished && (
          <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-6 space-y-4">
            <div className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              <span>{session.subj}</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>{session.lesson}</span>
            </div>
            <p className="text-2xl font-bold text-[#1b1840] dark:text-[#ecebff] tabular-nums">
              النتيجة: {session.okCount} من {session.qs.length}
            </p>
            <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              الأخطاء اتسجلت في سجل الأخطاء تلقائياً عشان تراجعها وتحلل نمطها.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleResetQuiz}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                اختبار تاني
              </button>
              <button
                type="button"
                onClick={onGoToLog}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] font-medium text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>افتح سجل الأخطاء</span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {session && currentQuestion && (
          <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              <div className="tabular-nums">
                <span>
                  سؤال {session.index + 1} من {session.qs.length}
                </span>
                <span className="mx-2" aria-hidden="true">
                  ·
                </span>
                <span>{session.subj}</span>
                <span className="mx-2" aria-hidden="true">
                  ·
                </span>
                <span>{session.lesson}</span>
              </div>
              {session.index === session.qs.length - 1 && (
                <span className="font-medium text-[#4b3fe0] dark:text-[#8c82ff]">
                  السؤال الخامس · فخ متوقع
                </span>
              )}
            </div>

            <p className="text-lg font-semibold text-[#1b1840] dark:text-[#ecebff] leading-relaxed">
              {currentQuestion.q}
            </p>

            <div>
              <label htmlFor="quiz-answer" className="sr-only">
                إجابتك
              </label>
              <textarea
                ref={answerInputRef}
                id="quiz-answer"
                rows={4}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                disabled={grading || gradeResult !== null}
                placeholder="اكتب إجابتك من غير مساعدة…"
                className="w-full rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3.5 py-2.5 text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] disabled:opacity-75 focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              />
            </div>

            {gradeResult === null ? (
              <button
                type="button"
                onClick={() => void handleGrade()}
                disabled={grading}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
              >
                {grading ? 'بصحّح…' : 'صحّح'}
              </button>
            ) : (
              <div className="pt-2 border-t border-[#dcd9f2] dark:border-[#2d2a5c] space-y-3">
                <div
                  className={`inline-flex items-center gap-2 font-bold text-base ${
                    gradeResult.ok
                      ? 'text-[#1f8f6a] dark:text-[#4fd1a1]'
                      : 'text-[#c23a5a] dark:text-[#ff7a97]'
                  }`}
                >
                  {gradeResult.ok ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{gradeResult.ok ? 'صح' : 'محتاج مراجعة'}</span>
                  {!gradeResult.ok && gradeResult.type && gradeResult.type !== '-' && (
                    <span className="text-sm font-medium text-[#625f8c] dark:text-[#a3a0cf]">
                      · نوع الغلط: {gradeResult.type}
                    </span>
                  )}
                </div>

                {gradeResult.note && (
                  <p className="text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                    {gradeResult.note}
                  </p>
                )}

                <div className="rounded-lg bg-[#f4f3fb] dark:bg-[#110f2a] p-3.5 text-sm text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap">
                  <span className="font-bold">القاعدة: </span>
                  {gradeResult.rule || currentQuestion.ideal}
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] font-bold text-sm hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  {session.index + 1 >= session.qs.length ? 'عرض النتيجة' : 'السؤال التالي'}
                </button>
              </div>
            )}

            {gradeError && (
              <p role="alert" className="text-sm text-[#c23a5a] dark:text-[#ff7a97] font-medium">
                {gradeError}
              </p>
            )}
          </div>
        )}

        <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
          اتأكد دايماً من كتاب الوزارة. الذكاء الاصطناعي ممكن يغلط خصوصاً في الحسابات الطويلة.
        </p>
      </div>

      <aside className="lg:col-span-4 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 space-y-4">
        <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
          نظام الاختبار السريع
        </h2>
        <ol className="space-y-2.5 text-sm text-[#625f8c] dark:text-[#a3a0cf] list-decimal list-inside">
          <li>اختر المادة واكتب اسم الدرس بدقة.</li>
          <li>هتتحطلك 5 أسئلة تدريجية، الخامس سؤال فخ على طريقة آخر السنة.</li>
          <li>اكتب إجابتك بنفسك من غير مساعدة علشان التصحيح يكشف نقطة الضعف.</li>
          <li>أي غلطة بتتضاف تلقائياً في سجل الأخطاء مع القاعدة الصحيحة.</li>
        </ol>

        {session && (
          <div className="pt-4 border-t border-[#dcd9f2] dark:border-[#2d2a5c] space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#625f8c] dark:text-[#a3a0cf]">التقدم الحالي</span>
              <span className="font-bold text-[#1b1840] dark:text-[#ecebff] tabular-nums">
                {Math.min(session.index, session.qs.length)} / {session.qs.length}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#625f8c] dark:text-[#a3a0cf]">إجابات صحيحة</span>
              <span className="font-bold text-[#1f8f6a] dark:text-[#4fd1a1] tabular-nums">
                {session.okCount}
              </span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
