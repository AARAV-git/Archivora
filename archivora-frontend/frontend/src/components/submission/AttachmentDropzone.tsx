'use client';

import { useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Paperclip, Trash2, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import { ALLOWED_ATTACHMENT_ACCEPT, MAX_ATTACHMENT_FILES } from '@/lib/utils/constants';
import { formatBytes } from '@/lib/utils/formatters';
import { validateAttachmentList } from '@/lib/validators/submission';

interface AttachmentDropzoneProps {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
}

export function AttachmentDropzone({ files, onChange, disabled }: AttachmentDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileErrors, setFileErrors] = useState<string[]>([]);

  const handleFiles = (incomingList: FileList | null) => {
    if (!incomingList || incomingList.length === 0) return;
    const { valid, errors } = validateAttachmentList(files, Array.from(incomingList));
    setFileErrors(errors);
    onChange(valid);
    if (inputRef.current) inputRef.current.value = '';
  };

  const removeAt = (index: number) => {
    setFileErrors([]);
    onChange(files.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-[#001D35]">
          Attachments <span className="font-normal text-slate-500">(optional)</span>
        </span>
        <span className="text-xs text-slate-500">
          {files.length}/{MAX_ATTACHMENT_FILES} files • Max 25 MB each
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (!disabled) handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors',
          dragActive
            ? 'border-[#00A67E] bg-[#ECFDF8]'
            : 'border-slate-300 bg-slate-50/60 hover:border-slate-400',
          disabled && 'opacity-60 pointer-events-none',
        )}
      >
        <UploadCloud className="h-6 w-6 text-[#001D35]" aria-hidden="true" />
        <p className="mt-2 text-xs font-medium text-[#001D35]">
          Drag and drop PDFs, slides, docs, or images here
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Supports PDF, DOCX, PPTX, XLSX, PNG, JPG, WEBP, GIF
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ALLOWED_ATTACHMENT_ACCEPT}
          className="sr-only"
          aria-label="Browse attachment files"
          onChange={(e) => handleFiles(e.target.files)}
          disabled={disabled}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || files.length >= MAX_ATTACHMENT_FILES}
        >
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
          Browse files
        </Button>
      </div>

      {fileErrors.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1">
          {fileErrors.map((err, i) => (
            <p key={i}>{err}</p>
          ))}
        </div>
      )}

      {files.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {files.map((file, idx) => {
            const isImg = file.type.startsWith('image/');
            return (
              <li
                key={`${file.name}-${file.size}-${idx}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#001D35]">
                    {isImg ? (
                      <ImageIcon className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
                    ) : (
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#001D35]">{file.name}</p>
                    <p className="text-[11px] text-slate-500">{formatBytes(file.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeAt(idx)}
                  aria-label={`Remove ${file.name}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  disabled={disabled}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
