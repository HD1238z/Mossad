import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { CurriculumProgressPanel } from './components/CurriculumProgressPanel';
import { DaysTrackerPanel } from './components/DaysTrackerPanel';
import { ErrorLogPanel } from './components/ErrorLogPanel';
import { LessonKeysPanel } from './components/LessonKeysPanel';
import { LessonLawsPanel } from './components/LessonLawsPanel';
import { MathPanel } from './components/MathPanel';
import { PastExamsPanel } from './components/PastExamsPanel';
import { QuizPanel } from './components/QuizPanel';
import { StudyPlannerPanel } from './components/StudyPlannerPanel';
import { TutorPanel } from './components/TutorPanel';
import {
  loadStudyTrack,
  saveStudyTrack,
  TRACK_LABELS,
} from './lib/progressStorage';
import {
  applyTheme,
  loadAppState,
  loadInitialTheme,
  saveAppState,
  type ThemeMode,
} from './lib/storage';
import type { AppStorageState, LoggedError, StudyTrack, TabId } from './types';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'quiz', label: 'اختبار' },
  { id: 'keys', label: 'مفاتيح الحل' },
  { id: 'laws', label: 'القوانين' },
  { id: 'math', label: 'الرياضيات' },
  { id: 'pastExams', label: 'امتحانات سابقة' },
  { id: 'tutor', label: 'تلقين' },
  { id: 'planner', label: 'تنظيم الوقت' },
  { id: 'log', label: 'سجل الأخطاء' },
  { id: 'progress', label: 'إنجاز المنهج' },
  { id: 'days', label: 'الـ 70 يوم' },
];

interface LessonPrefill {
  subject: string;
  lesson: string;
  nonce: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('quiz');
  const [track, setTrack] = useState<StudyTrack>(() => loadStudyTrack());
  const [state, setState] = useState<AppStorageState>(() => loadAppState());
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [quizPrefill, setQuizPrefill] = useState<LessonPrefill | null>(null);
  const [keysPrefill, setKeysPrefill] = useState<LessonPrefill | null>(null);
  const [lawsPrefill, setLawsPrefill] = useState<LessonPrefill | null>(null);

  const visibleTabs = TABS.filter(
    (tab) => !(track === 'science' && tab.id === 'math'),
  );

  const handleTrackChange = (nextTrack: StudyTrack) => {
    setTrack(nextTrack);
    saveStudyTrack(nextTrack);
    if (nextTrack === 'science' && activeTab === 'math') {
      setActiveTab('quiz');
    }
  };

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const updateState = (updater: (prev: AppStorageState) => AppStorageState) => {
    setState((prev) => {
      const next = updater(prev);
      saveAppState(next);
      return next;
    });
  };

  const handleLogError = (entry: LoggedError) => {
    updateState((prev) => ({
      ...prev,
      errs: [entry, ...prev.errs],
    }));
  };

  const handleDeleteError = (id: number) => {
    updateState((prev) => ({
      ...prev,
      errs: prev.errs.filter((item) => item.id !== id),
    }));
  };

  const handleToggleDay = (index: number) => {
    updateState((prev) => {
      const nextDays = [...prev.days];
      nextDays[index] = nextDays[index] ? 0 : 1;
      return { ...prev, days: nextDays };
    });
  };

  const completedDays = state.days.reduce((acc, d) => acc + (d ? 1 : 0), 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f3fb] dark:bg-[#110f2a] text-[#1b1840] dark:text-[#ecebff]">
      <header className="border-b border-[#dcd9f2] dark:border-[#2d2a5c] bg-white/90 dark:bg-[#1a1740]/90 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 xl:gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('quiz');
            }}
            className="text-lg sm:text-xl font-bold tracking-tight text-[#1b1840] dark:text-[#ecebff] whitespace-nowrap shrink-0"
          >
            كابتن{' '}
            <span className="text-xs sm:text-sm font-semibold text-[#4b3fe0] dark:text-[#8c82ff]">
              (عليك لعنة البطاطس 🥔)
            </span>
          </a>

          <nav
            role="tablist"
            aria-label="أقسام كابتن"
            className="hidden lg:flex items-center gap-2.5 xl:gap-4 h-full"
          >
            {visibleTabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-full px-1 inline-flex items-center text-xs xl:text-sm font-medium border-b-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2 ${
                    selected
                      ? 'text-[#1b1840] dark:text-[#ecebff] border-[#4b3fe0] dark:border-[#8c82ff] font-bold'
                      : 'text-[#625f8c] dark:text-[#a3a0cf] border-transparent hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs font-medium text-[#1b1840] dark:text-[#ecebff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4" aria-hidden="true" />
                <span>فاتح</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" aria-hidden="true" />
                <span>داكن</span>
              </>
            )}
          </button>
        </div>

        <nav
          role="tablist"
          aria-label="أقسام كابتن للموبايل"
          className="flex lg:hidden items-center gap-2 px-4 overflow-x-auto border-t border-[#dcd9f2] dark:border-[#2d2a5c]"
        >
          {visibleTabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-3 text-sm font-medium border-b-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  selected
                    ? 'text-[#1b1840] dark:text-[#ecebff] border-[#4b3fe0] dark:border-[#8c82ff] font-bold'
                    : 'text-[#625f8c] dark:text-[#a3a0cf] border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-base sm:text-lg text-[#625f8c] dark:text-[#a3a0cf]">
              شريك مذاكرتك لمنهج 3 ثانوي ({TRACK_LABELS[track]}). بيختبرك ويلقّنك ويحلل أخطاءك، ومش بيحل بدالك.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <div
                role="group"
                aria-label="اختيار الشعبة الدراسية"
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#e8e6f8] dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c]"
              >
                <span className="px-2 text-xs font-medium text-[#625f8c] dark:text-[#a3a0cf]">
                  الشعبة:
                </span>
                {(['science', 'math'] as const).map((t) => {
                  const selected = track === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleTrackChange(t)}
                      className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a]'
                          : 'text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff]'
                      }`}
                    >
                      {TRACK_LABELS[t]}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('days')}
                className="text-sm font-medium text-[#4b3fe0] dark:text-[#8c82ff] hover:underline cursor-pointer tabular-nums whitespace-nowrap shrink-0"
              >
                تقدم الـ 70 يوم: {completedDays} / 70
              </button>
            </div>
          </div>

          <div
            className="flex gap-0.5 h-5"
            aria-label={`شريط تقدم ${completedDays} من 70 يوم`}
          >
            {state.days.map((done, idx) => (
              <span
                key={idx}
                className={`flex-1 rounded-[1px] transition-colors ${
                  done
                    ? 'bg-gradient-to-b from-[#2a6df4] to-[#4b3fe0] dark:from-[#6aa0ff] dark:to-[#8c82ff]'
                    : 'bg-[#dcd9f2] dark:bg-[#2d2a5c]'
                }`}
              />
            ))}
          </div>
        </div>

        <section aria-label={visibleTabs.find((t) => t.id === activeTab)?.label}>
          {activeTab === 'quiz' && (
            <QuizPanel
              track={track}
              onLogError={handleLogError}
              onGoToLog={() => setActiveTab('log')}
              prefill={quizPrefill}
            />
          )}
          {activeTab === 'keys' && (
            <LessonKeysPanel
              track={track}
              prefill={keysPrefill}
              onStartQuizForLesson={(subject, lesson) => {
                setQuizPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('quiz');
              }}
            />
          )}
          {activeTab === 'laws' && (
            <LessonLawsPanel
              track={track}
              prefill={lawsPrefill}
              onStartQuizForLesson={(subject, lesson) => {
                setQuizPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('quiz');
              }}
            />
          )}
          {activeTab === 'math' && track === 'math' && (
            <MathPanel
              onOpenKeys={(subject, lesson) => {
                setKeysPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('keys');
              }}
              onOpenLaws={(subject, lesson) => {
                setLawsPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('laws');
              }}
              onOpenQuiz={(subject, lesson) => {
                setQuizPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('quiz');
              }}
            />
          )}
          {activeTab === 'pastExams' && (
            <PastExamsPanel
              track={track}
              onOpenQuiz={(subject, lesson) => {
                setQuizPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('quiz');
              }}
              onOpenKeys={(subject, lesson) => {
                setKeysPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('keys');
              }}
              onOpenLaws={(subject, lesson) => {
                setLawsPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('laws');
              }}
            />
          )}
          {activeTab === 'tutor' && <TutorPanel />}
          {activeTab === 'planner' && (
            <StudyPlannerPanel
              track={track}
              onStartQuizForLesson={(subject, lesson) => {
                setQuizPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('quiz');
              }}
              onOpenKeys={(subject, lesson) => {
                setKeysPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('keys');
              }}
              onOpenLaws={(subject, lesson) => {
                setLawsPrefill({ subject, lesson, nonce: Date.now() });
                setActiveTab('laws');
              }}
            />
          )}
          {activeTab === 'log' && (
            <ErrorLogPanel
              track={track}
              errors={state.errs}
              onDeleteError={handleDeleteError}
            />
          )}
          {activeTab === 'progress' && <CurriculumProgressPanel track={track} />}
          {activeTab === 'days' && (
            <DaysTrackerPanel days={state.days} onToggleDay={handleToggleDay} />
          )}
        </section>
      </main>

      <footer className="border-t border-[#dcd9f2] dark:border-[#2d2a5c] py-5 text-center text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          الحقوق : مسعد
        </div>
      </footer>
    </div>
  );
}
