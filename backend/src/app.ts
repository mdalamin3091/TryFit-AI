import { config } from './config'; // must be first — ensures dotenv is loaded
import path from 'path';
import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import routes from './routes';
import { errorHandler } from './middlewares/errorHandler';
import { notFound } from './middlewares/notFound';

const app: Application = express();

// 1. CORS — before all handlers, credentials on for cookie-based auth later
app.use(
  cors({
    origin: config.FRONTEND_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    // User identity travels in x-tryfit-user, so a browser calling the API directly
    // (rather than through the Next proxy) can pass its preflight.
    allowedHeaders: ['Content-Type', 'Authorization', 'x-tryfit-user'],
  }),
);

// 2. Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

// 3. Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// 4. Static files — serve uploaded images before API routes
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// 5. API routes
app.use('/api/v1', routes);

// 6. 404 & error handlers
app.use(notFound);
app.use(errorHandler);

export default app;
