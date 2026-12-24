import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from '@twiggy/database';
import { getCityCentroid, normalizeAllergens, normalizeCity, normalizeDiet, type DietType } from '@twiggy/shared';
import { config } from './config.js';

export interface JwtPayload {
  sub: string;
  email: string;
  isEval?: boolean;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userEmail?: string;
      isEvalUser?: boolean;
    }
  }
}

export function signToken(userId: string, email: string, isEval = false): string {
  return jwt.sign(
    { sub: userId, email, isEval },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, config.jwtSecret) as JwtPayload;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authorization: Bearer <TOKEN> header is required.',
      },
    });
    return;
  }
  try {
    const payload = verifyToken(token);
    if (!payload.sub) {
      res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Invalid bearer token.' } });
      return;
    }
    req.userId = payload.sub;
    req.userEmail = payload.email;
    req.isEvalUser = Boolean(payload.isEval);
    next();
  } catch {
    res.status(401).json({
      error: {
        code: 'INVALID_TOKEN',
        message: 'Bearer token is invalid or expired.',
      },
    });
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createEvalUserAndToken(params: {
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ token: string; userId: string }> {
  const idSuffix = crypto.randomBytes(6).toString('hex');
  const email = `eval-${idSuffix}@twiggygenie.eval`;
  const randomPassword = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await hashPassword(randomPassword);
  const city = normalizeCity(params.city);
  const coords = getCityCentroid(city);

  const user = await prisma.user.create({
    data: {
      email,
      name: `Eval User ${idSuffix.slice(0, 4).toUpperCase()}`,
      passwordHash,
      isEvalUser: true,
      profile: {
        create: {
          diet: normalizeDiet(params.diet),
          allergens: normalizeAllergens(params.allergens),
          city,
          defaultBudget: params.budget,
        },
      },
      addresses: {
        create: {
          label: 'Eval Default',
          line1: `${city} Central Test Address`,
          city,
          lat: coords.lat,
          lng: coords.lng,
          isDefault: true,
        },
      },
      cart: {
        create: { version: 1 },
      },
    },
  });

  const token = signToken(user.id, user.email, true);
  return { token, userId: user.id };
}
