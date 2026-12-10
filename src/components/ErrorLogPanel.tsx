import { useState, useMemo } from 'react';
import { AlertCircle, Check, Sparkles } from 'lucide-react';
import { callAi, formatAiErrorArabic, SYS_PROMPT } from '../lib/ai';
import { isSubjectAllowedForTrack } from '../lib/progressStorage';
import type { LoggedError, StudyTrack } from '../types';

interface ErrorLogPanelProps {
  track: StudyTrack;
  errors: LoggedError[];
  onDeleteError: (id: number) => void;
}

export function ErrorLogPanel({
  track,
  errors,
  onDeleteError,
}: ErrorLogPanelProps) {
  const [selectedType, setSelectedType] = useState<string>('الكل');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisText, setAnalysisText] = useState('');
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const trackErrors = useMemo(
    () => errors.filter((e) => isSubjectAllowedForTrack(e.subj, track)),
    [errors, track],
  );

  const countsByType = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of trackErrors) {
      const key = item.type || 'فهم';
      map[key] = (map[key] || 0) + 1;
    }
    return Object.entries(map);
  }, [trackErrors]);

  const filteredErrors = useMemo(() => {
    if (selectedType === 'الكل') return trackErrors;
    return trackErrors.filter((e) => (e.type || 'فهم') === selectedType);
  }, [trackErrors, selectedType]);

  const handleAnalyze = async () => {
    if (trackErrors.length === 0) {
      setAnalysisText('السجل فاضي. حل اختبار الأول.');
      setAnalysisError(null);
      return;
    }

    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisText('');

    const summaryLines = trackErrors
      .slice(0, 40)
      .map((e) => `${e.subj} | ${e.lesson} | ${e.type} | ${e.q}`)
      .join('\n');

    try {
      const text = await callAi(
        `${SYS_PROMPT}
ده سجل أخطاء الطالب (مادة | درس | نوع الغلط | السؤال):
${summaryLines}

حدد الأنماط المتكررة، رتب أضعف 3 نقاط، واعمل خطة علاج لـ 3 أيام. مختصر.`,
      );
      setAnalysisText(text);
    } catch (err: unknown) {
      setAnalysisError(formatAiErrorArabic(err, 'تعذّر التحليل. جرّب تاني.'));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 space-y-5">
        {trackErrors.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dcd9f2] dark:border-[#2d2a5c] pb-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#625f8c] dark:text-[#a3a0cf] tabular-nums">
              <span className="font-semibold text-[#1b1840] dark:text-[#ecebff]">
                إجمالي الأخطاء: {trackErrors.length}
              </span>
              {countsByType.map(([typeLabel, count]) => (
                <span key={typeLabel}>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  {typeLabel}: {count}
                </span>
              ))}
            </div>

            {countsByType.length > 1 && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#e8e6f8] dark:bg-[#1a1740]">
                {['الكل', ...countsByType.map(([t]) => t)].map((typeKey) => (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => setSelectedType(typeKey)}
                    className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      selectedType === typeKey
                        ? 'bg-white dark:bg-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                        : 'text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                    }`}
                  >
                    {typeKey}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl divide-y divide-[#dcd9f2] dark:divide-[#2d2a5c]">
          {filteredErrors.length === 0 ? (
            <div className="p-6 text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              مفيش أخطاء متسجلة. غلطاتك في الاختبار هتظهر هنا.
            </div>
          ) : (
            filteredErrors.map((entry) => (
              <article key={entry.id} className="p-5 space-y-3">
                <div className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
                  <span>{entry.subj}</span>
                  <span className="mx-2" aria-hidden="true">
                    ·
                  </span>
                  <span>{entry.lesson}</span>
                  <span className="mx-2" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-[#c23a5a] dark:text-[#ff7a97]">
                    {entry.type}
                  </span>
                </div>

                <h3 className="text-base sm:text-lg font-semibold text-[#1b1840] dark:text-[#ecebff]">
                  {entry.q}
                </h3>

                <div className="space-y-1.5 text-sm text-[#1b1840] dark:text-[#ecebff]">
                  <p>
                    <span className="font-bold">إجابتك: </span>
                    <span className="text-[#625f8c] dark:text-[#a3a0cf]">{entry.mine}</span>
                  </p>
                  <p className="whitespace-pre-wrap">
                    <span className="font-bold">القاعدة: </span>
                    {entry.rule}
                  </p>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onDeleteError(entry.id)}
                    className="min-h-[40px] px-4 py-1.5 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] text-sm font-medium inline-flex items-center gap-1.5 hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>اتعلمتها وحذفتها</span>
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      <aside className="lg:col-span-5 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
            تحليل أنماط الأخطاء
          </h2>
          <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf]">
            بيجمع غلطاتك ويطلع أضعف 3 نقاط مع خطة علاج عملية لـ 3 أيام.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleAnalyze()}
          disabled={analyzing}
          className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>{analyzing ? 'بحلل…' : 'حلّل أنماط أخطائي'}</span>
        </button>

        {analysisError && (
          <div
            role="alert"
            className="flex items-center gap-2 text-sm text-[#c23a5a] dark:text-[#ff7a97] font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{analysisError}</span>
          </div>
        )}

        {analysisText && (
          <div className="pt-3 border-t border-[#dcd9f2] dark:border-[#2d2a5c] text-sm sm:text-base text-[#1b1840] dark:text-[#ecebff] whitespace-pre-wrap leading-relaxed">
            {analysisText}
          </div>
        )}
      </aside>
    </div>
  );
}
