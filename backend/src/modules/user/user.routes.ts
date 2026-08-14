import { Router } from 'express';
import { requireUser } from '../../middlewares/resolveUser';
import { connectStore, getMe, signIn } from './user.controller';

const router = Router();

router.post('/sign-in', signIn);
router.get('/me', requireUser, getMe);
router.patch('/me/store', requireUser, connectStore);

export default router;
