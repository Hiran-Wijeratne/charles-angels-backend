import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { users, refreshTokens } from '../db/schema';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  getRefreshTokenExpiry,
} from '../utils/jwt';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const register = async (req: Request, res: Response): Promise<void> => {
  const { name, email, password, phone } = req.body;

  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    sendError(res, 'Email already registered', 409);
    return;
  }

  const rounds = parseInt(process.env.BCRYPT_ROUNDS ?? '12', 10);
  const hashedPassword = await bcrypt.hash(password, rounds);

  const [user] = await db
    .insert(users)
    .values({ name, email, password: hashedPassword, phone })
    .returning({ id: users.id, name: users.name, email: users.email, role: users.role });

  const accessToken  = signAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = signRefreshToken({ userId: user.id, email: user.email, role: user.role });

  await db.insert(refreshTokens).values({
    userId:    user.id,
    token:     refreshToken,
    expiresAt: getRefreshTokenExpiry(),
  });

  sendSuccess(res, { user, accessToken, refreshToken }, 'Registration successful', 201);
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) {
    sendError(res, 'Invalid email or password', 401);
    return;
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    sendError(res, 'Invalid email or password', 401);
    return;
  }

  const accessToken  = signAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = signRefreshToken({ userId: user.id, email: user.email, role: user.role });

  await db.insert(refreshTokens).values({
    userId:    user.id,
    token:     refreshToken,
    expiresAt: getRefreshTokenExpiry(),
  });

  const { password: _pw, ...safeUser } = user;
  sendSuccess(res, { user: safeUser, accessToken, refreshToken }, 'Login successful');
};

export const refresh = async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    sendError(res, 'Refresh token required', 400);
    return;
  }

  try {
    const payload = verifyRefreshToken(refreshToken);

    const [stored] = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.token, refreshToken))
      .limit(1);

    if (!stored || stored.expiresAt < new Date()) {
      sendError(res, 'Invalid or expired refresh token', 401);
      return;
    }

    const accessToken = signAccessToken({
      userId: payload.userId,
      email:  payload.email,
      role:   payload.role,
    });

    sendSuccess(res, { accessToken }, 'Token refreshed');
  } catch {
    sendError(res, 'Invalid refresh token', 401);
  }
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    await db.delete(refreshTokens).where(eq(refreshTokens.token, refreshToken));
  }
  sendSuccess(res, null, 'Logged out successfully');
};

export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  const [user] = await db
    .select({
      id:        users.id,
      name:      users.name,
      email:     users.email,
      role:      users.role,
      phone:     users.phone,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, req.user!.userId))
    .limit(1);

  if (!user) {
    sendError(res, 'User not found', 404);
    return;
  }
  sendSuccess(res, user);
};
