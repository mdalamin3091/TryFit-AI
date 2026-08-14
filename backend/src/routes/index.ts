import { Router } from 'express';
import analyticsRouter from '../modules/analytics/analytics.routes';
import healthRouter from '../modules/health/health.routes';
import presetModelRouter from '../modules/preset-model/preset-model.routes';
import productRouter from '../modules/product/product.routes';
import tryOnRouter from '../modules/try-on/try-on.routes';
import userRouter from '../modules/user/user.routes';

const router = Router();

router.use('/health', healthRouter);
router.use('/products', productRouter);
router.use('/preset-models', presetModelRouter);
router.use('/try-on', tryOnRouter);
router.use('/analytics', analyticsRouter);
router.use('/users', userRouter);

export default router;
