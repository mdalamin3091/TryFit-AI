import { Router } from 'express';
import { getProduct, listProducts } from './product.controller';

const router = Router();

router.get('/', listProducts);
router.get('/:slug', getProduct);

export default router;
