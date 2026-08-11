import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { presetModelService } from './preset-model.service';

export const listPresetModels = catchAsync(async (_req: Request, res: Response) => {
  const data = await presetModelService.listPresetModels();
  sendResponse(res, { statusCode: 200, success: true, message: 'Preset models retrieved', data });
});
