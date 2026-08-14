import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { userService } from './user.service';
import { connectStoreSchema, signInSchema } from './user.validation';

export const signIn = catchAsync(async (req: Request, res: Response) => {
  const body = signInSchema.parse(req.body);
  const user = await userService.signIn(body.email, body.name);
  sendResponse(res, { statusCode: 200, success: true, message: 'Signed in', data: user });
});

export const getMe = catchAsync(async (req: Request, res: Response) => {
  const user = await userService.getById(req.userId as string);
  sendResponse(res, { statusCode: 200, success: true, message: 'Account', data: user });
});

export const connectStore = catchAsync(async (req: Request, res: Response) => {
  const body = connectStoreSchema.parse(req.body);
  const user = await userService.connectStore(req.userId as string, body.platform, body.storeName);
  sendResponse(res, { statusCode: 200, success: true, message: 'Store connected', data: user });
});
