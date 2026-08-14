import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { analyticsService } from './analytics.service';
import type { TryOnEventInput } from './analytics.types';

export const createEvent = catchAsync(async (req: Request, res: Response) => {
  await analyticsService.recordEvent(req.body as TryOnEventInput);
  sendResponse(res, { statusCode: 201, success: true, message: 'Event recorded', data: null });
});

export const getSummary = catchAsync(async (_req: Request, res: Response) => {
  const data = await analyticsService.getSummary();
  sendResponse(res, { statusCode: 200, success: true, message: 'Analytics retrieved', data });
});
