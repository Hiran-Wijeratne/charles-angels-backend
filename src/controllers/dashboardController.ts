import { Response } from 'express';
import { eq, desc, sql } from 'drizzle-orm';
import { db } from '../db';
import { orders, orderItems, products, wishlist } from '../db/schema';
import { sendSuccess } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const getDashboard = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;

  const [recentOrders, wishlistItems, orderStats] = await Promise.all([
    // Last 5 orders
    db
      .select({
        id:            orders.id,
        status:        orders.status,
        total:         orders.total,
        trackingNumber:orders.trackingNumber,
        createdAt:     orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt))
      .limit(5),

    // Wishlist count + items
    db
      .select({
        id:      wishlist.id,
        product: {
          id:     products.id,
          name:   products.name,
          price:  products.price,
          images: products.images,
          inStock:products.inStock,
        },
      })
      .from(wishlist)
      .innerJoin(products, eq(wishlist.productId, products.id))
      .where(eq(wishlist.userId, userId))
      .limit(4),

    // Order stats
    db
      .select({
        total:     sql<number>`count(*)`,
        delivered: sql<number>`count(*) filter (where ${orders.status} = 'delivered')`,
        pending:   sql<number>`count(*) filter (where ${orders.status} = 'pending')`,
        spent:     sql<string>`coalesce(sum(${orders.total}), 0)`,
      })
      .from(orders)
      .where(eq(orders.userId, userId)),
  ]);

  // Recommended: top-rated products not yet ordered by this user
  const orderedProductIds = await db
    .select({ productId: orderItems.productId })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(eq(orders.userId, userId));

  const excludeIds = orderedProductIds.map((r) => r.productId);

  const recommended = await db
    .select({ id: products.id, name: products.name, price: products.price, images: products.images, rating: products.rating, brand: products.brand })
    .from(products)
    .where(eq(products.inStock, true))
    .orderBy(desc(products.rating))
    .limit(4);

  // Mock active promotions
  const promotions = [
    { id: 1, title: 'Summer Sale',      discount: '20% off Women\'s Collection', code: 'SUMMER20', expiresAt: '2025-08-31' },
    { id: 2, title: 'Free Shipping',    discount: 'On orders over Rs. 3000',     code: null,       expiresAt: null },
    { id: 3, title: 'New Member Offer', discount: '10% off your first order',    code: 'WELCOME10', expiresAt: '2025-12-31' },
  ];

  sendSuccess(res, {
    stats: {
      totalOrders:    Number(orderStats[0]?.total ?? 0),
      deliveredOrders:Number(orderStats[0]?.delivered ?? 0),
      pendingOrders:  Number(orderStats[0]?.pending ?? 0),
      totalSpent:     parseFloat(orderStats[0]?.spent ?? '0').toFixed(2),
      wishlistCount:  wishlistItems.length,
    },
    recentOrders,
    wishlistItems,
    recommended: recommended.filter((p) => !excludeIds.includes(p.id)),
    promotions,
  });
};
