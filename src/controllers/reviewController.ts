import { Response } from 'express';
import { eq, and, avg, count, ne, desc } from 'drizzle-orm';
import { db } from '../db';
import { reviews, products, users, orders, orderItems } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const getProductReviews = async (req: AuthRequest, res: Response): Promise<void> => {
  const productId = parseInt(String(req.params.productId), 10);

  const rows = await db
    .select({
      id:        reviews.id,
      rating:    reviews.rating,
      comment:   reviews.comment,
      createdAt: reviews.createdAt,
      updatedAt: reviews.updatedAt,
      userId:    reviews.userId,
      userName:  users.name,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.userId, users.id))
    .where(eq(reviews.productId, productId))
    .orderBy(desc(reviews.createdAt));

  sendSuccess(res, rows);
};

export const addReview = async (req: AuthRequest, res: Response): Promise<void> => {
  const productId = parseInt(String(req.params.productId), 10);
  const { rating, comment } = req.body;

  const [product] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
  if (!product) { sendError(res, 'Product not found', 404); return; }

  // Only allow reviews from customers who have ordered this product
  const [orderedItem] = await db
    .select({ id: orderItems.id })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.userId, req.user!.userId),
        eq(orderItems.productId, productId),
        ne(orders.status, 'cancelled'),
      ),
    )
    .limit(1);

  if (!orderedItem) {
    sendError(res, 'You can only review products you have purchased', 403);
    return;
  }

  const [existing] = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.userId, req.user!.userId), eq(reviews.productId, productId)))
    .limit(1);

  if (existing) { sendError(res, 'You have already reviewed this product', 409); return; }

  const [review] = await db
    .insert(reviews)
    .values({ userId: req.user!.userId, productId, rating, comment })
    .returning();

  await recomputeRating(productId);

  sendSuccess(res, review, 'Review submitted', 201);
};

export const updateReview = async (req: AuthRequest, res: Response): Promise<void> => {
  const reviewId = parseInt(String(req.params.id), 10);
  const { rating, comment } = req.body;

  const [updated] = await db
    .update(reviews)
    .set({ rating, comment, updatedAt: new Date() })
    .where(and(eq(reviews.id, reviewId), eq(reviews.userId, req.user!.userId)))
    .returning();

  if (!updated) { sendError(res, 'Review not found', 404); return; }

  await recomputeRating(updated.productId);
  sendSuccess(res, updated, 'Review updated');
};

export const deleteReview = async (req: AuthRequest, res: Response): Promise<void> => {
  const reviewId = parseInt(String(req.params.id), 10);
  const [deleted] = await db
    .delete(reviews)
    .where(and(eq(reviews.id, reviewId), eq(reviews.userId, req.user!.userId)))
    .returning();

  if (!deleted) { sendError(res, 'Review not found', 404); return; }

  await recomputeRating(deleted.productId);
  sendSuccess(res, null, 'Review deleted');
};

// ─── Internal ─────────────────────────────────────────────────────────────────

async function recomputeRating(productId: number) {
  const [stats] = await db
    .select({ avgRating: avg(reviews.rating), total: count() })
    .from(reviews)
    .where(eq(reviews.productId, productId));

  await db
    .update(products)
    .set({
      rating:      parseFloat(stats.avgRating ?? '0').toFixed(2),
      reviewCount: Number(stats.total),
      updatedAt:   new Date(),
    })
    .where(eq(products.id, productId));
}
