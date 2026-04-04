import { Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { orders } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

/**
 * Mock payment processor.
 * Replace processPayment() internals with a real gateway (Stripe, PayHere, etc.)
 * without changing the controller interface.
 */

interface PaymentResult {
  success:       boolean;
  transactionId: string;
  message:       string;
}

async function processPayment(
  _orderId: number,
  _amount: string,
  method: string,
  _cardDetails?: { number: string; expiry: string; cvv: string },
): Promise<PaymentResult> {
  // ── Swap this block for a real gateway SDK call ──────────────────────────
  await new Promise((r) => setTimeout(r, 300)); // simulate network latency

  const shouldFail = false; // set to true to test failure path

  if (shouldFail) {
    return { success: false, transactionId: '', message: 'Card declined' };
  }

  return {
    success:       true,
    transactionId: `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
    message:       `Payment via ${method} processed successfully`,
  };
  // ────────────────────────────────────────────────────────────────────────
}

export const initiatePayment = async (req: AuthRequest, res: Response): Promise<void> => {
  const orderId = parseInt(String(req.params.orderId), 10);
  const { paymentMethod, cardDetails } = req.body;

  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) { sendError(res, 'Order not found', 404); return; }
  if (order.userId !== req.user!.userId) { sendError(res, 'Forbidden', 403); return; }
  if (order.paymentStatus === 'paid') { sendError(res, 'Order is already paid', 400); return; }

  const result = await processPayment(orderId, order.total as string, paymentMethod, cardDetails);

  if (!result.success) {
    await db.update(orders).set({ paymentStatus: 'failed', updatedAt: new Date() }).where(eq(orders.id, orderId));
    sendError(res, result.message, 402);
    return;
  }

  await db
    .update(orders)
    .set({ paymentStatus: 'paid', status: 'processing', updatedAt: new Date() })
    .where(eq(orders.id, orderId));

  sendSuccess(res, {
    orderId,
    transactionId: result.transactionId,
    amount:        order.total,
    method:        paymentMethod,
  }, result.message);
};

export const getPaymentStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  const orderId = parseInt(String(req.params.orderId), 10);
  const [order]  = await db
    .select({ id: orders.id, paymentStatus: orders.paymentStatus, total: orders.total, paymentMethod: orders.paymentMethod })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!order) { sendError(res, 'Order not found', 404); return; }
  sendSuccess(res, order);
};
