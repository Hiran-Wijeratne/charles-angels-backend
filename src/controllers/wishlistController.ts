import { Response } from 'express';
import { eq, and } from 'drizzle-orm';
import { db } from '../db';
import { wishlist, products } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const getWishlist = async (req: AuthRequest, res: Response): Promise<void> => {
  const items = await db
    .select({
      id:        wishlist.id,
      createdAt: wishlist.createdAt,
      product: {
        id:           products.id,
        name:         products.name,
        price:        products.price,
        originalPrice:products.originalPrice,
        images:       products.images,
        inStock:      products.inStock,
        brand:        products.brand,
        category:     products.category,
        rating:       products.rating,
      },
    })
    .from(wishlist)
    .innerJoin(products, eq(wishlist.productId, products.id))
    .where(eq(wishlist.userId, req.user!.userId));

  sendSuccess(res, items);
};

export const addToWishlist = async (req: AuthRequest, res: Response): Promise<void> => {
  const { productId } = req.body;

  const [product] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
  if (!product) { sendError(res, 'Product not found', 404); return; }

  const [existing] = await db
    .select()
    .from(wishlist)
    .where(and(eq(wishlist.userId, req.user!.userId), eq(wishlist.productId, productId)))
    .limit(1);

  if (existing) { sendError(res, 'Product already in wishlist', 409); return; }

  const [item] = await db
    .insert(wishlist)
    .values({ userId: req.user!.userId, productId })
    .returning();

  sendSuccess(res, item, 'Added to wishlist', 201);
};

export const removeFromWishlist = async (req: AuthRequest, res: Response): Promise<void> => {
  const productId = parseInt(String(req.params.productId), 10);
  const deleted   = await db
    .delete(wishlist)
    .where(and(eq(wishlist.userId, req.user!.userId), eq(wishlist.productId, productId)))
    .returning();

  if (!deleted.length) { sendError(res, 'Item not found in wishlist', 404); return; }
  sendSuccess(res, null, 'Removed from wishlist');
};
