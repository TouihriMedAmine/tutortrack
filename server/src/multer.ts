import { randomBytes } from 'node:crypto';
import path from 'node:path';

import multer from 'multer';

import { config, ensureDirs } from './config.js';
import { HttpError } from './http.js';

/** 10 MB per file. */
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_FILES_PER_REQUEST = 8;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDirs();
    cb(null, config.uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname ?? '').toLowerCase();
    const safeExt = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '';
    cb(null, `${Date.now()}-${randomBytes(6).toString('hex')}${safeExt}`);
  },
});

function fileFilter(
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
): void {
  if (ALLOWED_MIME_TYPES.has((file.mimetype ?? '').toLowerCase())) {
    cb(null, true);
    return;
  }
  cb(new HttpError(400, `Unsupported file type "${file.mimetype}". Only images are accepted.`));
}

/** multer middleware writing images into `<repo>/uploads/`. */
export const uploadImages = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES_PER_REQUEST },
  fileFilter,
});
