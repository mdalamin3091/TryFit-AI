import { Request, Response } from 'express';
import { config } from '../../config';
import sendResponse from '../../utils/sendResponse';

export const healthCheck = (_req: Request, res: Response): void => {
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Server is running',
    data: {
      timestamp: new Date().toISOString(),
      // Reported so a test run can tell which provider it is actually talking
      // to. Playwright reuses an already-running server, which silently voids
      // the TRYON_PROVIDER=mock it sets on the one it would have started.
      provider: config.TRYON_PROVIDER,
    },
  });
};
