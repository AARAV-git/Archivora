export const APP_NAME = 'Archivora';
export const APP_TAGLINE = 'AI-Powered Personal Knowledge Library';

export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  dashboard: '/dashboard',
  submitLink: '/submit/link',
  submitScreenshot: '/submit/screenshot',
  repository: '/repository',
  contentDetail: (id: string) => `/content/${id}`,
  processing: '/processing',
  processingJob: (jobId: string) => `/processing/${jobId}`,
  search: '/search',
  settings: '/settings',
} as const;

export const MAX_ATTACHMENT_FILES = 10;
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const ALLOWED_SCREENSHOT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_SCREENSHOT_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'] as const;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export const ALLOWED_ATTACHMENT_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.pptx,.xlsx';

export const ALLOWED_SCREENSHOT_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif';

export const AUTH_STORAGE_KEY = 'archivora.auth.session';
export const AUTH_COOKIE_FLAG = 'archivora_auth_session';
export const UI_PREFS_STORAGE_KEY = 'archivora.ui.preferences';
export const DEV_PREVIEW_STORAGE_KEY = 'archivora.dev.preview_enabled';
