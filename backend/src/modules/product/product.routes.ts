import { Router } from 'express';
import validate from '../../middlewares/validate';
import { getProduct, listProducts, updateProductCapabilities } from './product.controller';
import { updateCapabilitiesSchema } from './product.validation';

const router = Router();

router.get('/', listProducts);
// Declared before '/:slug' so the literal path segment is not swallowed by the
// slug parameter.
router.patch('/:id/capabilities', validate(updateCapabilitiesSchema), updateProductCapabilities);
router.get('/:slug', getProduct);

export default router;
