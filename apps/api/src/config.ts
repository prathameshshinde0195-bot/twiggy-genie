import 'dotenv/config';
import path from 'node:path';
import dotenv from 'dotenv';

// Also support loading workspace root .env when running inside apps/api
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const rawSecret = process.env.JWT_SECRET;
if (!rawSecret && process.env.NODE_ENV === 'production') {
  console.warn('[SECURITY] JWT_SECRET not set in production environment. Set JWT_SECRET immediately.');
}

export const config = {
  port: Number(process.env.PORT ?? process.env.API_PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  jwtSecret: rawSecret || 'twiggy-genie-local-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigins: (process.env.CORS_ORIGINS ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  orderStepIntervalMs: Number(process.env.ORDER_STEP_INTERVAL_MS ?? 20000),
};
