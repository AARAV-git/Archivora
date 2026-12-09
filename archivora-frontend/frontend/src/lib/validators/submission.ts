import { z } from 'zod';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  ALLOWED_SCREENSHOT_MIME_TYPES,
  MAX_ATTACHMENT_FILES,
  MAX_FILE_SIZE_BYTES,
} from '@/lib/utils/constants';

const LINKEDIN_URL_REGEX =
  /^https?:\/\/(www\.)?(linkedin\.com\/(posts|feed\/update|pulse|embed\/feed\/update)|lnkd\.in\/)/i;

const LINKEDIN_PROFILE_REGEX = /^https?:\/\/(www\.)?linkedin\.com\/(in|company)\//i;

export function isValidLinkedInPostUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return LINKEDIN_URL_REGEX.test(url.toString());
  } catch {
    return false;
  }
}

export function normalizeLinkedInUrlPreview(value: string): string {
  try {
    const url = new URL(value.trim());
    const paramsToStrip = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_content',
      'utm_term',
      'rcm',
      'trk',
    ];
    for (const p of paramsToStrip) {
      url.searchParams.delete(p);
    }
    return url.toString();
  } catch {
    return value.trim();
  }
}

export const linkSubmissionSchema = z
  .object({
    isManualMode: z.boolean(),
    source_url: z.string().trim().max(2048, 'URL must be 2,048 characters or fewer.').optional(),
    original_text: z
      .string()
      .trim()
      .max(100000, 'Post text must be 100,000 characters or fewer.')
      .optional(),
    author_name: z.string().trim().max(255, 'Author name must be 255 characters or fewer.').optional(),
    author_profile_url: z.string().trim().optional(),
    publication_date: z.string().optional(),
    notes: z.string().trim().max(2000, 'Notes must be 2,000 characters or fewer.').optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.isManualMode) {
      if (!data.source_url) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please enter a LinkedIn post URL.',
          path: ['source_url'],
        });
      } else if (!isValidLinkedInPostUrl(data.source_url)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Enter a valid LinkedIn post URL (e.g. https://www.linkedin.com/posts/... or https://www.linkedin.com/feed/update/...).',
          path: ['source_url'],
        });
      }
    } else {
      if (!data.original_text || data.original_text.length < 50) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Manual post text must be at least 50 characters.',
          path: ['original_text'],
        });
      }
      if (data.source_url && !isValidLinkedInPostUrl(data.source_url)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'If provided, the URL must be a valid LinkedIn post link.',
          path: ['source_url'],
        });
      }
    }

    if (data.author_profile_url && !LINKEDIN_PROFILE_REGEX.test(data.author_profile_url)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Author profile URL must be a valid LinkedIn profile or company URL.',
        path: ['author_profile_url'],
      });
    }

    if (data.publication_date) {
      const parsed = new Date(data.publication_date);
      if (Number.isNaN(parsed.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please enter a valid publication date.',
          path: ['publication_date'],
        });
      } else if (parsed.getTime() > Date.now() + 86_400_000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Publication date cannot be in the future.',
          path: ['publication_date'],
        });
      }
    }
  });

export type LinkSubmissionFormValues = z.infer<typeof linkSubmissionSchema>;

export function validateAttachmentFile(file: File): string | null {
  const allowedMimes = new Set<string>(ALLOWED_ATTACHMENT_MIME_TYPES);
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const allowedExts = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'doc', 'docx', 'pptx', 'xlsx']);

  if (!allowedMimes.has(file.type) && !allowedExts.has(ext)) {
    return `${file.name}: unsupported file format. Allowed: PDF, PNG, JPG, GIF, WEBP, DOC, DOCX, PPTX, XLSX.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `${file.name}: exceeds the 25 MB per-file limit.`;
  }
  return null;
}

export function validateAttachmentList(existing: File[], incoming: File[]): { valid: File[]; errors: string[] } {
  const errors: string[] = [];
  const valid = [...existing];

  for (const file of incoming) {
    if (valid.length >= MAX_ATTACHMENT_FILES) {
      errors.push(`Maximum of ${MAX_ATTACHMENT_FILES} attachments per submission reached.`);
      break;
    }
    const err = validateAttachmentFile(file);
    if (err) {
      errors.push(err);
      continue;
    }
    const duplicate = valid.some((f) => f.name === file.name && f.size === file.size);
    if (!duplicate) {
      valid.push(file);
    }
  }

  return { valid, errors };
}

export function validateScreenshotFile(file: File): string | null {
  const allowedMimes = new Set<string>(ALLOWED_SCREENSHOT_MIME_TYPES);
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const allowedExts = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

  if (!allowedMimes.has(file.type) && !allowedExts.has(ext)) {
    return 'Unsupported image format. Upload a PNG, JPG, JPEG, WEBP, or GIF screenshot.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Screenshot exceeds the 25 MB maximum size limit.';
  }
  if (file.size === 0) {
    return 'Selected file is empty.';
  }
  return null;
}
