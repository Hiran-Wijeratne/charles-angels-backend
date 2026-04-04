import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { eq, and } from 'drizzle-orm';
import { db } from '../db';
import { users, addresses } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const getProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, phone: users.phone, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, req.user!.userId))
    .limit(1);

  if (!user) { sendError(res, 'User not found', 404); return; }
  sendSuccess(res, user);
};

export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, phone } = req.body;

  const [updated] = await db
    .update(users)
    .set({ name, phone, updatedAt: new Date() })
    .where(eq(users.id, req.user!.userId))
    .returning({ id: users.id, name: users.name, email: users.email, phone: users.phone });

  sendSuccess(res, updated, 'Profile updated');
};

export const updatePassword = async (req: AuthRequest, res: Response): Promise<void> => {
  const { currentPassword, newPassword } = req.body;

  const [user] = await db.select().from(users).where(eq(users.id, req.user!.userId)).limit(1);
  if (!user) { sendError(res, 'User not found', 404); return; }

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) { sendError(res, 'Current password is incorrect', 400); return; }

  const rounds = parseInt(process.env.BCRYPT_ROUNDS ?? '12', 10);
  const hashed = await bcrypt.hash(newPassword, rounds);

  await db.update(users).set({ password: hashed, updatedAt: new Date() }).where(eq(users.id, req.user!.userId));
  sendSuccess(res, null, 'Password updated');
};

// ─── Addresses ────────────────────────────────────────────────────────────────

export const getAddresses = async (req: AuthRequest, res: Response): Promise<void> => {
  const rows = await db.select().from(addresses).where(eq(addresses.userId, req.user!.userId));
  sendSuccess(res, rows);
};

export const addAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  const { fullName, phone, addressLine1, addressLine2, city, state, zipCode, country, isDefault } = req.body;

  if (isDefault) {
    await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.user!.userId));
  }

  const [address] = await db
    .insert(addresses)
    .values({ userId: req.user!.userId, fullName, phone, addressLine1, addressLine2, city, state, zipCode, country, isDefault: isDefault ?? false })
    .returning();

  sendSuccess(res, address, 'Address added', 201);
};

export const updateAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  const addressId = parseInt(String(req.params.id), 10);
  const { fullName, phone, addressLine1, addressLine2, city, state, zipCode, country, isDefault } = req.body;

  const [existing] = await db.select().from(addresses)
    .where(and(eq(addresses.id, addressId), eq(addresses.userId, req.user!.userId))).limit(1);
  if (!existing) { sendError(res, 'Address not found', 404); return; }

  if (isDefault) {
    await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.user!.userId));
  }

  const [updated] = await db
    .update(addresses)
    .set({ fullName, phone, addressLine1, addressLine2, city, state, zipCode, country, isDefault: isDefault ?? existing.isDefault })
    .where(eq(addresses.id, addressId))
    .returning();

  sendSuccess(res, updated, 'Address updated');
};

export const deleteAddress = async (req: AuthRequest, res: Response): Promise<void> => {
  const addressId = parseInt(String(req.params.id), 10);
  const deleted = await db.delete(addresses)
    .where(and(eq(addresses.id, addressId), eq(addresses.userId, req.user!.userId)))
    .returning();

  if (!deleted.length) { sendError(res, 'Address not found', 404); return; }
  sendSuccess(res, null, 'Address deleted');
};
