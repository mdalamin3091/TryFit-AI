import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { config } from '../../config';
import { prisma } from '../../lib/prisma';
import ApiError from '../../utils/ApiError';
import logger from '../../utils/logger';
import type { TryOnStatus } from '../../generated/client';
import { analyticsService } from '../analytics/analytics.service';
import { getTryOnProvider } from './providers';
import { engineFor } from './try-on.registry';
import type { CreateJobInput, TryOnJobResponse } from './try-on.types';

const MIN_EDGE = 512;

/** '/uploads/products/x.png' -> '<cwd>/uploads/products/x.png' */
function toAbsolute(publicPath: string): string {
  const relative = publicPath.replace(/^\/uploads\//, '');
  return path.join(config.UPLOADS_ROOT, relative);
}

function toPublic(absolutePath: string): string {
  return `/uploads/${path.relative(config.UPLOADS_ROOT, absolutePath).split(path.sep).join('/')}`;
}

async function safeUnlink(absolutePath?: string | null): Promise<void> {
  if (!absolutePath) return;
  await fs.unlink(absolutePath).catch(() => undefined);
}

async function assertLargeEnough(absolutePath: string): Promise<void> {
  const meta = await sharp(absolutePath).metadata();
  const shortEdge = Math.min(meta.width ?? 0, meta.height ?? 0);
  if (shortEdge < MIN_EDGE) {
    throw new ApiError(422, `Image is too small — needs at least ${MIN_EDGE}px on the short edge`);
  }
}

function toResponse(job: {
  id: string;
  status: TryOnJobResponse['status'];
  resultPath: string | null;
  errorMessage: string | null;
  createdAt: Date;
}): TryOnJobResponse {
  return {
    id: job.id,
    status: job.status,
    resultUrl: job.resultPath ? toPublic(job.resultPath) : null,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt.toISOString(),
  };
}

const createJob = async (input: CreateJobInput): Promise<TryOnJobResponse> => {
  const uploaded = [input.personImagePath, input.garmentImagePath].filter(Boolean) as string[];

  try {
    for (const file of uploaded) await assertLargeEnough(file);

    let garmentCategory = input.garmentCategory;
    // Uploads keep the schema default (flat_lay) — the UI collects no photo
    // type for them. Catalog garments carry their own, because half the
    // catalog is shot on a model and the provider needs that hint.
    let garmentPhotoType = input.garmentPhotoType;

    if (input.garmentSource === 'catalog') {
      const product = await prisma.product.findUnique({ where: { id: input.productId } });
      if (!product) throw new ApiError(404, 'Product not found');

      // The diffusion endpoint must never be asked to render something routed
      // to another engine — eyewear is composited in the browser and never
      // reaches a provider. FASHN has no category for it, so handing it over
      // would not error; it would return a plausible, wrong image.
      if (engineFor('photo', product.tryOnCategory) !== 'fashn_vton') {
        throw new ApiError(
          400,
          `${product.name} is not tried on with the diffusion engine — it renders in the browser`,
        );
      }

      // Both are nullable now: they are FASHN input parameters, and a product
      // routed to another engine has no reason to carry them.
      if (!product.garmentCategory || !product.garmentPhotoType) {
        throw new ApiError(400, `${product.name} is missing its garment category or photo type`);
      }

      garmentCategory = product.garmentCategory;
      garmentPhotoType = product.garmentPhotoType;
    }

    if (input.personSource === 'preset') {
      const preset = await prisma.presetModel.findUnique({ where: { id: input.presetModelId } });
      if (!preset) throw new ApiError(404, 'Preset model not found');
    }

    if (!garmentCategory) throw new ApiError(400, 'garmentCategory could not be determined');

    // Charged inside the same transaction that creates the job, after every
    // validation above has already passed — so a rejected upload or a product
    // routed to another engine never costs a credit. `updateMany` with a
    // `credits > 0` predicate is the atomic conditional write: a
    // findUnique-then-update pair is a race no matter how tight the window,
    // and two concurrent requests at one credit could otherwise both pass a
    // separate check and drive the balance negative.
    //
    // Every request that reaches this endpoint is the diffusion path — eyewear
    // composites in the browser and never arrives here — so one request is one
    // credit, with no per-engine branching anywhere.
    //
    // Anonymous requests are free: the reference storefront has no account
    // behind it, and a shop demoing the layer should not need one.
    const job = await prisma.$transaction(async (tx) => {
      if (input.userId) {
        const charged = await tx.user.updateMany({
          where: { id: input.userId, credits: { gt: 0 } },
          data: { credits: { decrement: 1 } },
        });

        if (charged.count === 0) {
          const exists = await tx.user.findUnique({
            where: { id: input.userId },
            select: { id: true },
          });
          if (!exists) throw new ApiError(401, 'Not signed in');
          throw new ApiError(402, 'You have no credits left. Upgrade to continue.');
        }
      }

      return tx.tryOnJob.create({
        data: {
          personSource: input.personSource,
          presetModelId: input.presetModelId ?? null,
          personImagePath: input.personImagePath ?? null,
          garmentSource: input.garmentSource,
          productId: input.productId ?? null,
          garmentImagePath: input.garmentImagePath ?? null,
          garmentCategory,
          garmentPhotoType,
          userId: input.userId ?? null,
          provider: config.TRYON_PROVIDER,
          expiresAt: new Date(Date.now() + config.TRYON_JOB_TTL_HOURS * 3600_000),
        },
      });
    });

    void processJob(job.id);

    void analyticsService.recordEvent({
      productId: input.productId,
      mode: 'photo',
      engine: 'fashn_vton',
      type: 'started',
    });

    return toResponse(job);
  } catch (err) {
    for (const file of uploaded) await safeUnlink(file);
    throw err;
  }
};

async function resolveInputPaths(jobId: string): Promise<{
  personPath: string;
  garmentPath: string;
}> {
  const job = await prisma.tryOnJob.findUniqueOrThrow({
    where: { id: jobId },
    include: { presetModel: true, product: true },
  });

  const personPath =
    job.personSource === 'preset' ? toAbsolute(job.presetModel!.imageUrl) : job.personImagePath!;
  const garmentPath =
    job.garmentSource === 'catalog' ? toAbsolute(job.product!.imageUrl) : job.garmentImagePath!;

  return { personPath, garmentPath };
}

async function processJob(jobId: string): Promise<void> {
  try {
    await prisma.tryOnJob.update({ where: { id: jobId }, data: { status: 'processing' } });

    const job = await prisma.tryOnJob.findUniqueOrThrow({ where: { id: jobId } });
    const { personPath, garmentPath } = await resolveInputPaths(jobId);
    const provider = getTryOnProvider();

    const buffer = await Promise.race([
      provider.generate({
        personPath,
        garmentPath,
        category: job.garmentCategory,
        photoType: job.garmentPhotoType,
      }),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error('Try-on timed out')), config.TRYON_TIMEOUT_MS),
      ),
    ]);

    const resultPath = path.join(config.UPLOADS_ROOT, 'results', `${jobId}.png`);
    await fs.writeFile(resultPath, buffer);

    await prisma.tryOnJob.update({
      where: { id: jobId },
      data: { status: 'completed', resultPath, completedAt: new Date() },
    });

    // Stricter than the spec's 24h sweep: the source photo has served its
    // purpose the moment the result exists, so it goes now. The sweeper still
    // covers the result and any garment upload at expiry.
    await safeUnlink(job.personImagePath);

    void analyticsService.recordEvent({
      productId: job.productId ?? undefined,
      mode: 'photo',
      engine: 'fashn_vton',
      type: 'completed',
    });

    logger.info(`try-on ${jobId} completed via ${provider.name}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Try-on failed';
    logger.error(`try-on ${jobId} failed: ${message}`);

    const job = await prisma.tryOnJob.findUnique({ where: { id: jobId } });
    await safeUnlink(job?.personImagePath);
    await safeUnlink(job?.garmentImagePath);

    await prisma.tryOnJob
      .update({
        where: { id: jobId },
        data: { status: 'failed', errorMessage: message, completedAt: new Date() },
      })
      .catch(() => undefined);

    // Charging for a generation that never arrived is the kind of thing a user
    // notices once and never forgets. Refund on the way out.
    if (job?.userId) {
      await prisma.user
        .update({ where: { id: job.userId }, data: { credits: { increment: 1 } } })
        .catch(() => undefined);
    }

    void analyticsService.recordEvent({
      productId: job?.productId ?? undefined,
      mode: 'photo',
      engine: 'fashn_vton',
      type: 'failed',
    });
  }
}

/**
 * Deviation from the brief: a rejected request (multer's own 413/415, or a
 * zod validation failure that throws before `createJob` ever runs) must not
 * leave a file multer already wrote to disk. `createJob`'s own try/catch only
 * covers failures *inside* itself, so this is invoked from a router-level
 * error middleware that sees every rejection, upload-stage or validation-stage.
 */
const discardUploads = async (paths: string[]): Promise<void> => {
  for (const p of paths) await safeUnlink(p);
};

const getJob = async (id: string): Promise<TryOnJobResponse> => {
  const job = await prisma.tryOnJob.findUnique({ where: { id } });
  if (!job) throw new ApiError(404, 'Try-on job not found');
  return toResponse(job);
};

export interface HistoryEntry {
  id: string;
  status: TryOnStatus;
  resultUrl: string | null;
  productName: string | null;
  createdAt: string;
}

const listHistory = async (userId: string): Promise<HistoryEntry[]> => {
  const jobs = await prisma.tryOnJob.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 24,
    include: { product: { select: { name: true } } },
  });

  return jobs.map((job) => ({
    id: job.id,
    status: job.status,
    resultUrl: job.resultPath ? toPublic(job.resultPath) : null,
    productName: job.product?.name ?? null,
    createdAt: job.createdAt.toISOString(),
  }));
};

/**
 * Background maintenance runs fire-and-forget at startup and on an interval, so
 * an unhandled rejection here reaches process.on('unhandledRejection') and
 * kills the HTTP server. A database that is merely unreachable — Postgres not
 * started yet, a restart, a network blip — must not take the API down with it.
 * Both routines swallow their own failures and log; the interval retries.
 */
function logMaintenanceFailure(task: string, err: unknown): void {
  const raw = err instanceof Error ? err.message : String(err);
  // Prisma messages open with a blank line, so take the first line that has
  // something in it — a warning that logs nothing is worse than no warning.
  const summary =
    raw
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) ?? 'unknown error';
  const code = (err as { code?: string })?.code;
  logger.warn(`${task} skipped${code ? ` (${code})` : ''}: ${summary}`);
}

/** In-process work dies with the process — never leave a job polling forever. */
const recoverInterruptedJobs = async (): Promise<void> => {
  try {
    const { count } = await prisma.tryOnJob.updateMany({
      where: { status: { in: ['pending', 'processing'] } },
      data: { status: 'failed', errorMessage: 'Interrupted by server restart' },
    });
    if (count > 0) logger.warn(`marked ${count} interrupted try-on job(s) as failed`);
  } catch (err) {
    logMaintenanceFailure('interrupted-job recovery', err);
  }
};

const sweepExpired = async (): Promise<void> => {
  try {
    const expired = await prisma.tryOnJob.findMany({ where: { expiresAt: { lte: new Date() } } });
    for (const job of expired) {
      await safeUnlink(job.personImagePath);
      await safeUnlink(job.garmentImagePath);
      await safeUnlink(job.resultPath);
    }
    if (expired.length > 0) {
      await prisma.tryOnJob.deleteMany({ where: { id: { in: expired.map((j) => j.id) } } });
      logger.info(`swept ${expired.length} expired try-on job(s)`);
    }
  } catch (err) {
    logMaintenanceFailure('expired-job sweep', err);
  }
};

const startSweeper = (): NodeJS.Timeout => {
  void sweepExpired();
  return setInterval(() => void sweepExpired(), 3600_000);
};

export const tryOnService = {
  createJob,
  getJob,
  listHistory,
  recoverInterruptedJobs,
  startSweeper,
  sweepExpired,
  discardUploads,
};
