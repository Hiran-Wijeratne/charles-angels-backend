import { Response } from 'express';
import { eq, desc } from 'drizzle-orm';
import { db } from '../db';
import { orders, orderItems, cart, products } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

const generateTrackingNumber = (): string =>
  `TRK${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

export const placeOrder = async (req: AuthRequest, res: Response): Promise<void> => {
  const { shippingAddress, paymentMethod = 'cod', notes } = req.body;

  // Fetch user's cart with product details
  const cartItems = await db
    .select({
      cartId:        cart.id,
      quantity:      cart.quantity,
      selectedSize:  cart.selectedSize,
      selectedColor: cart.selectedColor,
      productId:     products.id,
      price:         products.price,
      name:          products.name,
      inStock:       products.inStock,
    })
    .from(cart)
    .innerJoin(products, eq(cart.productId, products.id))
    .where(eq(cart.userId, req.user!.userId));

  if (!cartItems.length) {
    sendError(res, 'Cart is empty', 400);
    return;
  }

  const outOfStock = cartItems.filter((i) => !i.inStock);
  if (outOfStock.length) {
    sendError(res, `These items are out of stock: ${outOfStock.map((i) => i.name).join(', ')}`, 400);
    return;
  }

  const total = cartItems.reduce(
    (sum, item) => sum + parseFloat(item.price as string) * item.quantity,
    0,
  );

  // Create order + items in one logical block
  const [order] = await db
    .insert(orders)
    .values({
      userId:          req.user!.userId,
      total:           total.toFixed(2),
      shippingAddress,
      paymentMethod,
      paymentStatus:   paymentMethod === 'cod' ? 'pending' : 'paid',
      trackingNumber:  generateTrackingNumber(),
      notes,
    })
    .returning();

  await db.insert(orderItems).values(
    cartItems.map((item) => ({
      orderId:       order.id,
      productId:     item.productId,
      quantity:      item.quantity,
      priceAtOrder:  item.price as string,
      selectedSize:  item.selectedSize,
      selectedColor: item.selectedColor,
    })),
  );

  // Clear cart after order placed
  await db.delete(cart).where(eq(cart.userId, req.user!.userId));

  const fullOrder = await getOrderById(order.id);
  sendSuccess(res, fullOrder, 'Order placed successfully', 201);
};

export const getOrders = async (req: AuthRequest, res: Response): Promise<void> => {
  const userOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, req.user!.userId))
    .orderBy(desc(orders.createdAt));

  const ordersWithItems = await Promise.all(userOrders.map((o) => getOrderById(o.id)));
  sendSuccess(res, ordersWithItems.filter(Boolean));
};

export const getOrder = async (req: AuthRequest, res: Response): Promise<void> => {
  const orderId = parseInt(String(req.params.id), 10);
  const order   = await getOrderById(orderId);

  if (!order) { sendError(res, 'Order not found', 404); return; }
  if (order.userId !== req.user!.userId && req.user!.role !== 'admin') {
    sendError(res, 'Forbidden', 403);
    return;
  }
  sendSuccess(res, order);
};

export const cancelOrder = async (req: AuthRequest, res: Response): Promise<void> => {
  const orderId = parseInt(String(req.params.id), 10);

  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) { sendError(res, 'Order not found', 404); return; }
  if (order.userId !== req.user!.userId) { sendError(res, 'Forbidden', 403); return; }
  if (order.status === 'delivered') { sendError(res, 'Delivered orders cannot be cancelled', 400); return; }
  if (order.status === 'cancelled') { sendError(res, 'Order is already cancelled', 400); return; }

  const [updated] = await db
    .update(orders)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(eq(orders.id, orderId))
    .returning();

  sendSuccess(res, updated, 'Order cancelled successfully');
};

export const updateOrderStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  const orderId = parseInt(String(req.params.id), 10);
  const { status } = req.body;

  const [updated] = await db
    .update(orders)
    .set({ status, updatedAt: new Date() })
    .where(eq(orders.id, orderId))
    .returning();

  if (!updated) { sendError(res, 'Order not found', 404); return; }
  sendSuccess(res, updated, 'Order status updated');
};

// ─── Internal helper ─────────────────────────────────────────────────────────

async function getOrderById(orderId: number) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return null;

  const items = await db
    .select({
      id:            orderItems.id,
      quantity:      orderItems.quantity,
      priceAtOrder:  orderItems.priceAtOrder,
      selectedSize:  orderItems.selectedSize,
      selectedColor: orderItems.selectedColor,
      product: {
        id:     products.id,
        name:   products.name,
        images: products.images,
        brand:  products.brand,
      },
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, orderId));

  return { ...order, items };
}
