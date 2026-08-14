import { NextFunction, Request, Response, Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../../config';
import { optionalUser, requireUser } from '../../middlewares/resolveUser';
import { createTryOn, getHistory, getTryOn } from './try-on.controller';
import { tryOnService } from './try-on.service';
import { uploadTryOnImages } from './try-on.upload';

const router = Router();

// Cost guard, not a security control: every request on the fal provider is real money.
// NOTE: behind the Next.js proxy every request shares one source address, so
// this is a GLOBAL ceiling on try-ons per hour, not a per-visitor one. Raise
// TRYON_RATE_LIMIT_PER_HOUR before any demo with more than a couple of people.
const createLimiter = rateLimit({
  windowMs: 3600_000,
  limit: config.TRYON_RATE_LIMIT_PER_HOUR,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many try-ons from this address. Try again later.' },
});

router.post('/', optionalUser, createLimiter, uploadTryOnImages, createTryOn);
// Declared before '/:id' so the literal path segment is not swallowed by the
// id parameter — see product.routes.ts for the same precedent.
router.get('/history', requireUser, getHistory);
router.get('/:id', getTryOn);

// A file multer already wrote to disk must not survive a rejected request.
// This covers multer's own failures (413/415, which never reach the
// controller) as well as zod validation failures thrown before
// tryOnService.createJob runs — createJob's own cleanup only covers errors
// raised *inside* itself.
router.use((err: unknown, req: Request, _res: Response, next: NextFunction) => {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
  const paths = Object.values(files)
    .flatMap((f) => f ?? [])
    .map((f) => f.path);
  void tryOnService.discardUploads(paths);
  next(err);
});

export default router;
