import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { tryOnService } from './try-on.service';
import { createTryOnSchema } from './try-on.validation';
import ApiError from '../../utils/ApiError';

type UploadedFiles = Record<string, Express.Multer.File[] | undefined>;

export const createTryOn = catchAsync(async (req: Request, res: Response) => {
  const body = createTryOnSchema.parse(req.body);
  const files = (req.files ?? {}) as UploadedFiles;

  const personImagePath = files['personImage']?.[0]?.path;
  const garmentImagePath = files['garmentImage']?.[0]?.path;

  if (body.personSource === 'upload' && !personImagePath) {
    throw new ApiError(400, 'personImage file is required when personSource is upload');
  }
  if (body.garmentSource === 'upload' && !garmentImagePath) {
    throw new ApiError(400, 'garmentImage file is required when garmentSource is upload');
  }

  const job = await tryOnService.createJob({
    personSource: body.personSource,
    presetModelId: body.presetModelId,
    personImagePath,
    garmentSource: body.garmentSource,
    productId: body.productId,
    garmentImagePath,
    garmentCategory: body.garmentCategory,
    garmentPhotoType: body.garmentPhotoType,
    userId: req.userId,
  });

  sendResponse(res, {
    statusCode: 202,
    success: true,
    message: 'Try-on job accepted',
    data: job,
  });
});

export const getTryOn = catchAsync(async (req: Request, res: Response) => {
  const job = await tryOnService.getJob(req.params['id'] as string);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Try-on job retrieved',
    data: job,
  });
});

export const getHistory = catchAsync(async (req: Request, res: Response) => {
  const history = await tryOnService.listHistory(req.userId as string);
  sendResponse(res, { statusCode: 200, success: true, message: 'History', data: history });
});
