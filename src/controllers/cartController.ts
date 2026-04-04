import { Response } from 'express';
import { eq, and } from 'drizzle-orm';
import { db } from '../db';
import { cart, products } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const getCart = async (req: AuthRequest, res: Response): Promise<void> => {
  const items = await db
    .select({
      id:            cart.id,
      quantity:      cart.quantity,
      selectedSize:  cart.selectedSize,
      selectedColor: cart.selectedColor,
      createdAt:     cart.createdAt,
      product: {
        id:           products.id,
        name:         products.name,
        price:        products.price,
        originalPrice:products.originalPrice,
        images:       products.images,
        inStock:      products.inStock,
        brand:        products.brand,
        category:     products.category,
      },
    })
    .from(cart)
    .innerJoin(products, eq(cart.productId, products.id))
    .where(eq(cart.userId, req.user!.userId));

  const total = items.reduce(
    (sum, item) => sum + parseFloat(item.product.price as string) * item.quantity,
    0,
  );

  sendSuccess(res, { items, total: total.toFixed(2), itemCount: items.length });
};

export const addToCart = async (req: AuthRequest, res: Response): Promise<void> => {
  const { productId, quantity = 1, selectedSize, selectedColor } = req.body;

  const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!product) { sendError(res, 'Product not found', 404); return; }
  if (!product.inStock) { sendError(res, 'Product is out of stock', 400); return; }

  const [existing] = await db
    .select()
    .from(cart)
    .where(and(eq(cart.userId, req.user!.userId), eq(cart.productId, productId)))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(cart)
      .set({ quantity: existing.quantity + quantity })
      .where(eq(cart.id, existing.id))
      .returning();
    sendSuccess(res, updated, 'Cart updated');
    return;
  }

  const [item] = await db
    .insert(cart)
    .values({ userId: req.user!.userId, productId, quantity, selectedSize, selectedColor })
    .returning();

  sendSuccess(res, item, 'Added to cart', 201);
};

export const updateCartItem = async (req: AuthRequest, res: Response): Promise<void> => {
  const cartId   = parseInt(String(req.params.id), 10);
  const { quantity } = req.body;

  if (quantity <= 0) {
    await db.delete(cart).where(and(eq(cart.id, cartId), eq(cart.userId, req.user!.userId)));
    sendSuccess(res, null, 'Item removed from cart');
    return;
  }

  const [updated] = await db
    .update(cart)
    .set({ quantity })
    .where(and(eq(cart.id, cartId), eq(cart.userId, req.user!.userId)))
    .returning();

  if (!updated) { sendError(res, 'Cart item not found', 404); return; }
  sendSuccess(res, updated, 'Cart updated');
};

export const removeFromCart = async (req: AuthRequest, res: Response): Promise<void> => {
  const cartId = parseInt(String(req.params.id), 10);
  const deleted = await db
    .delete(cart)
    .where(and(eq(cart.id, cartId), eq(cart.userId, req.user!.userId)))
    .returning();

  if (!deleted.length) { sendError(res, 'Cart item not found', 404); return; }
  sendSuccess(res, null, 'Removed from cart');
};

export const clearCart = async (req: AuthRequest, res: Response): Promise<void> => {
  await db.delete(cart).where(eq(cart.userId, req.user!.userId));
  sendSuccess(res, null, 'Cart cleared');
};
