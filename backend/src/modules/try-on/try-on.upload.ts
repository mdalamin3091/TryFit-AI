import crypto from 'crypto';
import path from 'path';
import multer from 'multer';
import { config } from '../../config';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(config.UPLOADS_ROOT, 'files')),
  filename: (_req, file, cb) =>
    cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});

export const uploadTryOnImages = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (!ACCEPTED.includes(file.mimetype)) {
      cb(new Error('UNSUPPORTED_MEDIA_TYPE'));
      return;
    }
    cb(null, true);
  },
}).fields([
  { name: 'personImage', maxCount: 1 },
  { name: 'garmentImage', maxCount: 1 },
]);
