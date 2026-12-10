import { useState, useRef, type ChangeEvent, type ClipboardEvent } from 'react';
import { AlertCircle, ImagePlus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { callAi, formatAiErrorArabic, SYS_PROMPT } from '../lib/ai';
import {
  filesToImageAttachments,
  imageAttachmentToSrc,
  MAX_IMAGE_ATTACHMENTS,
} from '../lib/imageUtils';
import type { ChatMessage, ImageAttachment } from '../types';
import { ImageUploadBox } from './ImageUploadBox';

export function TutorPanel() {
  const [problem, setProblem] = useState('');
  const [problemImages, setProblemImages] = useState<ImageAttachment[]>([]);
  const [attempt, setAttempt] = useState('');
  const [reply, setReply] = useState('');
  const [replyImages, setReplyImages] = useState<ImageAttachment[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const probRef = useRef<HTMLTextAreaElement>(null);
  const attRef = useRef<HTMLTextAreaElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const replyFileRef = useRef<HTMLInputElement>(null);

  const requestTutorReply = async (conversation: ChatMessage[]) => {
    setLoading(true);
    setErrorMsg(null);

    const payloadMessages: ChatMessage[] = conversation.map((m, idx) =>
      idx === 0
        ? {
            role: 'user',
            content: `${SYS_PROMPT}
انت مدرس سقراطي لطلاب الصف الثالث الثانوي العلمي المصري (2026-2027): ممنوع تحل المسألة أو تدي الإجابة النهائية. لو فيه صورة مرفقة للسؤال أو الرسم أو خطوات الطالب، اقرأ كل المعطيات والأرقام والرموز في الصورة بدقة أولاً. اديني تلميح واحد أو سؤال واحد يوجهني للخطوة الجاية، ولو محاولتي غلط وضّح مكان الغلط من غير ما تصلحه. لما أوصل للحل أكّد وسمّي القاعدة اللي استخدمتها.

${m.content}`,
            ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
          }
        : m,
    );

    try {
      const text = await callAi(payloadMessages);
      setMessages([...conversation, { role: 'assistant', content: text }]);
    } catch (err: unknown) {
      setErrorMsg(formatAiErrorArabic(err, 'تعذّر الرد. جرّب تاني.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePasteProblemImage = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (loading) return;
    const imageFiles = Array.from(e.clipboardData.items)
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);

    if (imageFiles.length === 0) return;
    e.preventDefault();
    const { added, error } = await filesToImageAttachments(
      imageFiles,
      problemImages.length,
      MAX_IMAGE_ATTACHMENTS,
    );
    if (added.length > 0) {
      setProblemImages((prev) => [...prev, ...added]);
    }
    if (error) {
      setErrorMsg(error);
    }
  };

  const handleAttachReplyFiles = async (fileList: FileList | File[]) => {
    if (loading) return;
    const { added, error } = await filesToImageAttachments(
      fileList,
      replyImages.length,
      MAX_IMAGE_ATTACHMENTS,
    );
    if (added.length > 0) {
      setReplyImages((prev) => [...prev, ...added]);
    }
    if (error) {
      setErrorMsg(error);
    }
  };

  const handleReplyFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await handleAttachReplyFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handlePasteReplyImage = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (loading) return;
    const imageFiles = Array.from(e.clipboardData.items)
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);

    if (imageFiles.length === 0) return;
    e.preventDefault();
    await handleAttachReplyFiles(imageFiles);
  };

  const handleStartHint = async () => {
    const p = problem.trim();
    const a = attempt.trim();
    if (!p && problemImages.length === 0) {
      probRef.current?.focus();
      return;
    }
    if (!a) {
      attRef.current?.focus();
      return;
    }

    const problemText = p || 'السؤال مرفق في الصورة.';
    const initial: ChatMessage[] = [
      {
        role: 'user',
        content: `المسألة: ${problemText}\nمحاولتي: ${a}`,
        ...(problemImages.length > 0 ? { images: problemImages } : {}),
      },
    ];
    setMessages(initial);
    await requestTutorReply(initial);
  };

  const handleFollowUp = async () => {
    const r = reply.trim();
    if (!r && replyImages.length === 0) {
      replyRef.current?.focus();
      return;
    }
    const nextConversation: ChatMessage[] = [
      ...messages,
      {
        role: 'user',
        content: r || 'صورة متابعة للخطوة الحالية:',
        ...(replyImages.length > 0 ? { images: replyImages } : {}),
      },
    ];
    setMessages(nextConversation);
    setReply('');
    setReplyImages([]);
    await requestTutorReply(nextConversation);
  };

  const handleReset = () => {
    setMessages([]);
    setReply('');
    setReplyImages([]);
    setProblemImages([]);
    setErrorMsg(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <label
            htmlFor="prob"
            className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
          >
            المسألة أو السؤال
          </label>
          <textarea
            ref={probRef}
            id="prob"
            rows={4}
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            onPaste={(e) => void handlePasteProblemImage(e)}
            disabled={loading}
            placeholder="اكتب المسألة أو الفكرة اللي واقف عندها — أو ارفع صورة السؤال تحت"
            className="w-full rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3.5 py-2.5 text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
          />
        </div>

        <ImageUploadBox
          id="tutor-problem-images"
          label="رفع صور الأسئلة (اختياري)"
          hint="ارفع صورة السؤال من الكتاب أو الامتحان أو اسحبها هنا أو الصقها (Ctrl+V)."
          images={problemImages}
          onChange={setProblemImages}
          disabled={loading}
        />

        <div>
          <label
            htmlFor="att"
            className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff] mb-1.5"
          >
            وصلت لإيه؟
          </label>
          <textarea
            ref={attRef}
            id="att"
            rows={3}
            value={attempt}
            onChange={(e) => setAttempt(e.target.value)}
            disabled={loading}
            placeholder="اكتب محاولتك أو فكرتك (لو مش عارف تبدأ اكتب: مش عارف أبدأ منين)."
            className="w-full rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3.5 py-2.5 text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void handleStartHint()}
            disabled={loading}
            className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4b3fe0] dark:bg-[#8c82ff] text-white dark:text-[#110f2a] font-bold text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
          >
            {loading && messages.length <= 1 ? 'بفكر في التلميح…' : 'هات تلميح'}
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              disabled={loading}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#625f8c] dark:text-[#a3a0cf] hover:text-[#1b1840] dark:hover:text-[#ecebff] text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>مسألة جديدة</span>
            </button>
          )}
        </div>
      </div>

      <div className="lg:col-span-7 bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-5 sm:p-6 min-h-[340px] flex flex-col justify-between">
        <div>
          <h2 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff] mb-3">
            حوار التلقين السقراطي
          </h2>

          {messages.length === 0 ? (
            <p className="text-sm text-[#625f8c] dark:text-[#a3a0cf] leading-relaxed">
              اكتب المسألة أو ارفع صورتها مع محاولتك الأول. كابتن مش هيحل المسألة بدالك، لكنه هيقرأ السؤال والرسومات اللي في الصورة ويدّيك تلميح واحد أو سؤال يوصلك للخطوة الجاية بنفسك.
            </p>
          ) : (
            <div className="space-y-3">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-4 py-3 text-sm sm:text-base whitespace-pre-wrap leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#e8e6f8] dark:bg-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                      : 'bg-[#f8f7fd] dark:bg-[#110f2a] border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#625f8c] dark:text-[#a3a0cf] mb-1">
                    {msg.role === 'user' ? 'أنت' : 'كابتن'}
                  </div>

                  {msg.images && msg.images.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-2">
                      {msg.images.map((img, imgIdx) => {
                        const src = imageAttachmentToSrc(img);
                        return (
                          <button
                            key={imgIdx}
                            type="button"
                            onClick={() => setLightboxSrc(src)}
                            aria-label={`عرض صورة السؤال ${imgIdx + 1}`}
                            className="w-24 h-24 rounded-lg overflow-hidden border border-[#dcd9f2] dark:border-[#413d7a] bg-white dark:bg-[#1a1740] cursor-pointer hover:opacity-90 transition-opacity"
                          >
                            <img
                              src={src}
                              alt={img.name || `صورة مرفقة ${imgIdx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {msg.content}
                </div>
              ))}

              {loading && (
                <div className="rounded-xl px-4 py-3 bg-[#f8f7fd] dark:bg-[#110f2a] border border-[#dcd9f2] dark:border-[#2d2a5c] text-sm text-[#625f8c] dark:text-[#a3a0cf]">
                  بيقرأ السؤال وبيجهّز التلميح…
                </div>
              )}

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
          )}
        </div>

        {messages.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#dcd9f2] dark:border-[#2d2a5c] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="rep"
                className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff]"
              >
                ردك (أو ارفع صورة خطوة الحل)
              </label>

              <div>
                <input
                  ref={replyFileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={loading || replyImages.length >= MAX_IMAGE_ATTACHMENTS}
                  onChange={(e) => void handleReplyFileChange(e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => replyFileRef.current?.click()}
                  disabled={loading || replyImages.length >= MAX_IMAGE_ATTACHMENTS}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-xs font-medium text-[#4b3fe0] dark:text-[#8c82ff] hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إرفاق صورة</span>
                </button>
              </div>
            </div>

            {replyImages.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {replyImages.map((img, idx) => {
                  const src = imageAttachmentToSrc(img);
                  return (
                    <div
                      key={idx}
                      className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#dcd9f2] dark:border-[#2d2a5c]"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxSrc(src)}
                        className="w-full h-full block cursor-pointer"
                      >
                        <img
                          src={src}
                          alt={img.name || `صورة الرد ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReplyImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`حذف صورة الرد ${idx + 1}`}
                        className="absolute top-0.5 left-0.5 w-5 h-5 rounded bg-[#1b1840]/80 text-white flex items-center justify-center hover:bg-[#c23a5a] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                ref={replyRef}
                id="rep"
                rows={2}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onPaste={(e) => void handlePasteReplyImage(e)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !loading) {
                    e.preventDefault();
                    void handleFollowUp();
                  }
                }}
                disabled={loading}
                placeholder="اكتب خطوتك الجاية أو استفسارك (أو الصق صورة)…"
                className="flex-1 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a] px-3.5 py-2 text-[#1b1840] dark:text-[#ecebff] placeholder:text-[#625f8c] dark:placeholder:text-[#a3a0cf] focus-visible:outline-3 focus-visible:outline-[#2a6df4] focus-visible:outline-offset-2"
              />
              <button
                type="button"
                onClick={() => void handleFollowUp()}
                disabled={loading}
                className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] font-bold text-sm hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 self-end sm:self-stretch"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>ابعت</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="عرض الصورة بالحجم الكامل"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl max-h-[85vh] bg-white dark:bg-[#1a1740] rounded-xl p-2 border border-[#dcd9f2] dark:border-[#2d2a5c]"
          >
            <button
              type="button"
              onClick={() => setLightboxSrc(null)}
              aria-label="إغلاق الصورة"
              className="absolute top-3 left-3 w-9 h-9 rounded-lg bg-[#1b1840]/80 text-white flex items-center justify-center hover:bg-[#c23a5a] cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
            <img
              src={lightboxSrc}
              alt="عرض الصورة بالحجم الكامل"
              className="max-w-full max-h-[80vh] object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
