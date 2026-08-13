import { Router } from 'express';
import validate from '../../middlewares/validate';
import { createEvent, getSummary } from './analytics.controller';
import { createEventSchema } from './analytics.validation';

const router = Router();

// Deliberately not behind the try-on rate limiter: logging an event costs
// nothing, and dropping events would make the dashboard lie.
router.post('/events', validate(createEventSchema), createEvent);
router.get('/summary', getSummary);

export default router;
