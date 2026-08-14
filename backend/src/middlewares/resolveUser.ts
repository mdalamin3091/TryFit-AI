import { NextFunction, Request, Response } from 'express';
import ApiError from '../utils/ApiError';

declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
  }
}

/**
 * Identity is one header. There is no session and no password — swapping in
 * real auth later means rewriting this file and nothing else, because every
 * call site receives a user id either way.
 */
export const requireUser = (req: Request, _res: Response, next: NextFunction): void => {
  const id = req.header('x-tryfit-user');
  if (!id) {
    next(new ApiError(401, 'Not signed in'));
    return;
  }
  req.userId = id;
  next();
};

/** Same, but a missing header is allowed — used by the try-on endpoint, which
 *  still serves the reference storefront anonymously. */
export const optionalUser = (req: Request, _res: Response, next: NextFunction): void => {
  const id = req.header('x-tryfit-user');
  if (id) req.userId = id;
  next();
};
