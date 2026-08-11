import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { productService } from './product.service';

export const listProducts = catchAsync(async (_req: Request, res: Response) => {
  const data = await productService.listProducts();
  sendResponse(res, { statusCode: 200, success: true, message: 'Products retrieved', data });
});

export const getProduct = catchAsync(async (req: Request, res: Response) => {
  const data = await productService.getProductBySlug(req.params['slug'] as string);
  sendResponse(res, { statusCode: 200, success: true, message: 'Product retrieved', data });
});
