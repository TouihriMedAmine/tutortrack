import { Router } from 'express';

import { requireAuth } from '../auth.js';
import { publicFileUrl } from '../config.js';
import { HttpError } from '../http.js';
import { uploadImages } from '../multer.js';

export const uploadRouter = Router();

/** `POST /upload` — multipart/form-data, field name `file`. */
uploadRouter.post('/upload', requireAuth, uploadImages.single('file'), (req, res) => {
  const file = req.file;
  if (!file) throw new HttpError(400, 'A file is required (form field name: "file")');
  res.status(201).json({ url: publicFileUrl(file.filename, req) });
});
