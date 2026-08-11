import { Router } from 'express';
import { listPresetModels } from './preset-model.controller';

const router = Router();

router.get('/', listPresetModels);

export default router;
