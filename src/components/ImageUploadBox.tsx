import { useRef, useState, type ChangeEvent, type DragEvent, type ClipboardEvent } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import {
  filesToImageAttachments,
  imageAttachmentToSrc,
  MAX_IMAGE_ATTACHMENTS,
} from '../lib/imageUtils';
import type { ImageAttachment } from '../types';

interface ImageUploadBoxProps {
  id: string;
  label: string;
  hint?: string;
  images: ImageAttachment[];
  onChange: (next: ImageAttachment[]) => void;
  disabled?: boolean;
  maxImages?: number;
}

export function ImageUploadBox({
  id,
  label,
  hint,
  images,
  onChange,
  disabled = false,
  maxImages = MAX_IMAGE_ATTACHMENTS,
}: ImageUploadBoxProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | File[]) => {
    if (disabled || processing) return;
    setProcessing(true);
    setUploadError(null);
    try {
      const { added, error } = await filesToImageAttachments(
        fileList,
        images.length,
        maxImages,
      );
      if (added.length > 0) {
        onChange([...images, ...added]);
      }
      if (error) {
        setUploadError(error);
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await handleFiles(files);
    }
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleFiles(e.dataTransfer.files);
    }
  };

  const handlePaste = async (e: ClipboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const items = Array.from(e.clipboardData.items);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleFiles(imageFiles);
    }
  };

  const handleRemove = (index: number) => {
    setUploadError(null);
    onChange(images.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-sm font-medium text-[#1b1840] dark:text-[#ecebff]"
        >
          {label}
        </label>
        {images.length > 0 && (
          <span className="text-xs font-medium text-[#4b3fe0] dark:text-[#8c82ff] tabular-nums">
            {images.length} / {maxImages} صور
          </span>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => void handleDrop(e)}
        onPaste={(e) => void handlePaste(e)}
        className={`rounded-lg border border-dashed p-3.5 transition-colors ${
          dragging
            ? 'border-[#4b3fe0] dark:border-[#8c82ff] bg-[#4b3fe0]/5 dark:bg-[#8c82ff]/10'
            : 'border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#f8f7fd] dark:bg-[#110f2a]'
        }`}
      >
        <input
          ref={fileInputRef}
          id={id}
          type="file"
          accept="image/*"
          multiple
          disabled={disabled || processing || images.length >= maxImages}
          onChange={(e) => void handleInputChange(e)}
          className="sr-only"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs text-[#625f8c] dark:text-[#a3a0cf]">
            <p className="font-medium text-[#1b1840] dark:text-[#ecebff]">
              {hint || 'ارفع صورة السؤال أو اسحبها هنا أو اعمل لصق (Ctrl+V).'}
            </p>
            <p>يدعم JPG / PNG / WebP حتى {maxImages} صور.</p>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || processing || images.length >= maxImages}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] font-bold text-xs inline-flex items-center justify-center gap-1.5 hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
            <span>{processing ? 'جاري تجهيز الصورة…' : 'اختيار صورة'}</span>
          </button>
        </div>

        {images.length > 0 && (
          <div className="mt-3 pt-3 border-t border-[#dcd9f2] dark:border-[#2d2a5c] flex flex-wrap gap-2.5">
            {images.map((img, idx) => {
              const src = imageAttachmentToSrc(img);
              return (
                <div
                  key={`${img.name || 'img'}-${idx}`}
                  className="relative group w-20 h-20 rounded-lg overflow-hidden border border-[#dcd9f2] dark:border-[#2d2a5c] bg-white dark:bg-[#1a1740]"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewSrc(src)}
                    aria-label={`معاينة الصورة ${idx + 1}`}
                    className="w-full h-full block cursor-pointer"
                  >
                    <img
                      src={src}
                      alt={img.name || `صورة مرفقة ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    disabled={disabled}
                    aria-label={`حذف الصورة ${idx + 1}`}
                    className="absolute top-1 left-1 w-6 h-6 rounded-md bg-[#1b1840]/80 text-white flex items-center justify-center hover:bg-[#c23a5a] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {uploadError && (
        <p role="alert" className="text-xs text-[#c23a5a] dark:text-[#ff7a97] font-medium">
          {uploadError}
        </p>
      )}

      {previewSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="معاينة الصورة"
          onClick={() => setPreviewSrc(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl max-h-[85vh] bg-white dark:bg-[#1a1740] rounded-xl p-2 border border-[#dcd9f2] dark:border-[#2d2a5c]"
          >
            <button
              type="button"
              onClick={() => setPreviewSrc(null)}
              aria-label="إغلاق المعاينة"
              className="absolute top-3 left-3 w-9 h-9 rounded-lg bg-[#1b1840]/80 text-white flex items-center justify-center hover:bg-[#c23a5a] cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
            <img
              src={previewSrc}
              alt="معاينة الصورة المرفوعة"
              className="max-w-full max-h-[80vh] object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
