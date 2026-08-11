import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const TRYON_PROVIDERS = ['mock', 'gradio', 'fal'] as const;
type TryOnProviderName = (typeof TRYON_PROVIDERS)[number];

/** Fail at startup with the offending variable named, not at first use. */
function requireProvider(raw: string): TryOnProviderName {
  if (!(TRYON_PROVIDERS as readonly string[]).includes(raw)) {
    throw new Error(
      `Invalid TRYON_PROVIDER: "${raw}". Expected one of: ${TRYON_PROVIDERS.join(', ')}`,
    );
  }
  return raw as TryOnProviderName;
}

function requirePositiveInt(name: string, raw: string): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${name}: "${raw}". Expected a positive integer.`);
  }
  return parsed;
}

export const config = {
  NODE_ENV: process.env['NODE_ENV'] ?? 'development',
  PORT: parseInt(process.env['PORT'] ?? '5000', 10),
  DATABASE_URL: process.env['DATABASE_URL'] ?? '',
  BACKEND_URL: process.env['BACKEND_URL'] ?? 'http://localhost:5000',
  FRONTEND_URL: process.env['FRONTEND_URL'] ?? 'http://localhost:3000',
  TRYON_PROVIDER: requireProvider(process.env['TRYON_PROVIDER'] ?? 'mock'),
  FAL_KEY: process.env['FAL_KEY'] ?? '',
  HF_TOKEN: process.env['HF_TOKEN'] ?? '',
  TRYON_JOB_TTL_HOURS: requirePositiveInt(
    'TRYON_JOB_TTL_HOURS',
    process.env['TRYON_JOB_TTL_HOURS'] ?? '24',
  ),
  TRYON_RATE_LIMIT_PER_HOUR: requirePositiveInt(
    'TRYON_RATE_LIMIT_PER_HOUR',
    process.env['TRYON_RATE_LIMIT_PER_HOUR'] ?? '10',
  ),
  TRYON_TIMEOUT_MS: requirePositiveInt('TRYON_TIMEOUT_MS', process.env['TRYON_TIMEOUT_MS'] ?? '60000'),
  UPLOADS_ROOT: path.join(process.cwd(), 'uploads'),
} as const;
