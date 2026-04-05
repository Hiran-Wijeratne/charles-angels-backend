import { Response } from 'express';
import { eq, desc, sql, gte, and, ne, inArray } from 'drizzle-orm';
import { db } from '../db';
import { orders, orderItems, products, users, supportTickets } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

// ─── Overview ──────────────────────────────────────────────────────────────────

export const getOverview = async (_req: AuthRequest, res: Response): Promise<void> => {
  const now = new Date();
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    [revenueRow],
    [orderCountRow],
    [userCountRow],
    [productCountRow],
    [pendingRow],
    [lowStockRow],
    recentOrders,
    monthlySalesRaw,
    orderStatusRaw,
    topProductsRaw,
  ] = await Promise.all([
    db.select({ total: sql<string>`coalesce(sum(${orders.total}), 0)` }).from(orders).where(ne(orders.status, 'cancelled')),
    db.select({ count: sql<number>`count(*)` }).from(orders),
    db.select({ count: sql<number>`count(*)` }).from(users),
    db.select({ count: sql<number>`count(*)` }).from(products),
    db.select({ count: sql<number>`count(*)` }).from(orders).where(eq(orders.status, 'pending')),
    db.select({ count: sql<number>`count(*)` }).from(products).where(
      and(eq(products.inStock, true), sql`${products.stockQuantity} < 5`)
    ),
    // Recent 10 orders with user email
    db.select({
      id:        orders.id,
      status:    orders.status,
      total:     orders.total,
      createdAt: orders.createdAt,
      userName:  users.name,
      userEmail: users.email,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .orderBy(desc(orders.createdAt))
    .limit(10),
    // Monthly sales last 6 months
    db.select({
      month:   sql<string>`to_char(date_trunc('month', ${orders.createdAt}), 'Mon YYYY')`,
      revenue: sql<string>`coalesce(sum(${orders.total}), 0)`,
      count:   sql<number>`count(*)`,
    })
    .from(orders)
    .where(and(gte(orders.createdAt, sixMonthsAgo), ne(orders.status, 'cancelled')))
    .groupBy(sql`date_trunc('month', ${orders.createdAt})`)
    .orderBy(sql`date_trunc('month', ${orders.createdAt})`),
    // Order status counts
    db.select({
      status: orders.status,
      count:  sql<number>`count(*)`,
    })
    .from(orders)
    .groupBy(orders.status),
    // Top 5 products by units sold
    db.select({
      id:        products.id,
      name:      products.name,
      brand:     products.brand,
      totalSold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
      revenue:   sql<string>`coalesce(sum(${orderItems.quantity} * ${orderItems.priceAtOrder}::numeric), 0)`,
    })
    .from(products)
    .leftJoin(orderItems, eq(orderItems.productId, products.id))
    .groupBy(products.id, products.name, products.brand)
    .orderBy(desc(sql`sum(${orderItems.quantity})`))
    .limit(5),
  ]);

  const statusMap: Record<string, number> = {};
  for (const row of orderStatusRaw) statusMap[row.status] = Number(row.count);

  sendSuccess(res, {
    totalRevenue:   parseFloat(revenueRow?.total ?? '0').toFixed(2),
    totalOrders:    Number(orderCountRow?.count ?? 0),
    totalUsers:     Number(userCountRow?.count ?? 0),
    totalProducts:  Number(productCountRow?.count ?? 0),
    pendingOrders:  Number(pendingRow?.count ?? 0),
    lowStockCount:  Number(lowStockRow?.count ?? 0),
    recentOrders,
    monthlySales:   monthlySalesRaw.map(r => ({
      month:   r.month,
      revenue: parseFloat(r.revenue),
      orders:  Number(r.count),
    })),
    ordersByStatus: {
      pending:    statusMap['pending']    ?? 0,
      processing: statusMap['processing'] ?? 0,
      shipped:    statusMap['shipped']    ?? 0,
      delivered:  statusMap['delivered']  ?? 0,
      cancelled:  statusMap['cancelled']  ?? 0,
    },
    topProducts: topProductsRaw.map(p => ({
      id:        p.id,
      name:      p.name,
      brand:     p.brand,
      totalSold: Number(p.totalSold),
      revenue:   parseFloat(p.revenue).toFixed(2),
    })),
  });
};

// ─── Users ─────────────────────────────────────────────────────────────────────

export const getUsers = async (_req: AuthRequest, res: Response): Promise<void> => {
  const rows = await db.select({
    id:        users.id,
    name:      users.name,
    email:     users.email,
    role:      users.role,
    phone:     users.phone,
    createdAt: users.createdAt,
    orderCount: sql<number>`(select count(*) from ${orders} where ${orders.userId} = ${users.id})`,
  })
  .from(users)
  .orderBy(desc(users.createdAt));

  sendSuccess(res, rows);
};

export const updateUserRole = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = parseInt(String(req.params.id), 10);
  const { role } = req.body;

  if (!['customer', 'supporting_staff', 'admin'].includes(role)) {
    sendError(res, 'Invalid role', 400); return;
  }
  // Prevent demoting yourself
  if (userId === req.user!.userId) {
    sendError(res, 'Cannot change your own role', 400); return;
  }

  const [updated] = await db
    .update(users)
    .set({ role, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning({ id: users.id, name: users.name, email: users.email, role: users.role });

  if (!updated) { sendError(res, 'User not found', 404); return; }
  sendSuccess(res, updated, 'Role updated');
};

// ─── Orders (admin view — all orders) ─────────────────────────────────────────

export const getAllOrders = async (_req: AuthRequest, res: Response): Promise<void> => {
  const rows = await db.select({
    id:              orders.id,
    userId:          orders.userId,
    status:          orders.status,
    total:           orders.total,
    paymentMethod:   orders.paymentMethod,
    paymentStatus:   orders.paymentStatus,
    trackingNumber:  orders.trackingNumber,
    shippingAddress: orders.shippingAddress,
    createdAt:       orders.createdAt,
    updatedAt:       orders.updatedAt,
    userName:        users.name,
    userEmail:       users.email,
  })
  .from(orders)
  .innerJoin(users, eq(orders.userId, users.id))
  .orderBy(desc(orders.createdAt));

  if (rows.length === 0) { sendSuccess(res, []); return; }

  const orderIds = rows.map(r => r.id);
  const allItems = await db.select({
    orderId:       orderItems.orderId,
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
  .where(inArray(orderItems.orderId, orderIds));

  const itemsByOrder = new Map<number, typeof allItems>();
  for (const item of allItems) {
    if (!itemsByOrder.has(item.orderId)) itemsByOrder.set(item.orderId, []);
    itemsByOrder.get(item.orderId)!.push(item);
  }

  sendSuccess(res, rows.map(r => ({ ...r, items: itemsByOrder.get(r.id) ?? [] })));
};

// ─── Support Tickets (admin view) ──────────────────────────────────────────────

export const getAllTickets = async (_req: AuthRequest, res: Response): Promise<void> => {
  const rows = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
  sendSuccess(res, rows);
};

export const updateTicketStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  const ticketId = parseInt(String(req.params.id), 10);
  const { status } = req.body;

  if (!['open', 'in_progress', 'resolved', 'closed'].includes(status)) {
    sendError(res, 'Invalid status', 400); return;
  }

  const [updated] = await db
    .update(supportTickets)
    .set({ status, updatedAt: new Date() })
    .where(eq(supportTickets.id, ticketId))
    .returning();

  if (!updated) { sendError(res, 'Ticket not found', 404); return; }
  sendSuccess(res, updated, 'Ticket status updated');
};

// ─── Stock quick-update ────────────────────────────────────────────────────────

export const updateStock = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const { stockQuantity, inStock, price } = req.body;

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (stockQuantity !== undefined) patch.stockQuantity = stockQuantity;
  if (inStock !== undefined) patch.inStock = inStock;
  if (price !== undefined) patch.price = price;

  const [updated] = await db
    .update(products)
    .set(patch)
    .where(eq(products.id, id))
    .returning();

  if (!updated) { sendError(res, 'Product not found', 404); return; }
  sendSuccess(res, updated, 'Stock updated');
};

// ─── Sales Reports ─────────────────────────────────────────────────────────────

export const getReports = async (_req: AuthRequest, res: Response): Promise<void> => {
  const now = new Date();
  const sixMonthsAgo  = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [
    monthlySalesRaw,
    categoryRaw,
    topProductsRaw,
    [thisMonthRow],
    [lastMonthRow],
    [newUsersRow],
    [activeRow],
  ] = await Promise.all([
    // Monthly revenue + order count last 6 months
    db.select({
      month:   sql<string>`to_char(date_trunc('month', ${orders.createdAt}), 'Mon YYYY')`,
      revenue: sql<string>`coalesce(sum(${orders.total}), 0)`,
      count:   sql<number>`count(*)`,
      avg:     sql<string>`coalesce(avg(${orders.total}), 0)`,
    })
    .from(orders)
    .where(and(gte(orders.createdAt, sixMonthsAgo), ne(orders.status, 'cancelled')))
    .groupBy(sql`date_trunc('month', ${orders.createdAt})`)
    .orderBy(sql`date_trunc('month', ${orders.createdAt})`),

    // Revenue by category
    db.select({
      category: products.category,
      revenue:  sql<string>`coalesce(sum(${orderItems.quantity} * ${orderItems.priceAtOrder}::numeric), 0)`,
      units:    sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .groupBy(products.category)
    .orderBy(desc(sql`sum(${orderItems.quantity} * ${orderItems.priceAtOrder}::numeric)`)),

    // Top 10 products
    db.select({
      id:        products.id,
      name:      products.name,
      brand:     products.brand,
      category:  products.category,
      totalSold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
      revenue:   sql<string>`coalesce(sum(${orderItems.quantity} * ${orderItems.priceAtOrder}::numeric), 0)`,
    })
    .from(products)
    .leftJoin(orderItems, eq(orderItems.productId, products.id))
    .groupBy(products.id)
    .orderBy(desc(sql`sum(${orderItems.quantity} * ${orderItems.priceAtOrder}::numeric)`))
    .limit(10),

    // This month revenue
    db.select({ revenue: sql<string>`coalesce(sum(${orders.total}), 0)` })
      .from(orders).where(and(gte(orders.createdAt, thisMonthStart), ne(orders.status, 'cancelled'))),

    // Last month revenue
    db.select({ revenue: sql<string>`coalesce(sum(${orders.total}), 0)` })
      .from(orders).where(and(
        gte(orders.createdAt, lastMonthStart),
        sql`${orders.createdAt} < ${thisMonthStart}`,
        ne(orders.status, 'cancelled')
      )),

    // New users this month
    db.select({ count: sql<number>`count(*)` }).from(users).where(gte(users.createdAt, thisMonthStart)),

    // Active customers (placed at least one order)
    db.select({ count: sql<number>`count(distinct ${orders.userId})` }).from(orders),
  ]);

  const thisMonthRevenue = parseFloat(thisMonthRow?.revenue ?? '0');
  const lastMonthRevenue = parseFloat(lastMonthRow?.revenue ?? '0');
  const growth = lastMonthRevenue > 0
    ? ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100
    : 0;

  sendSuccess(res, {
    monthlySales: monthlySalesRaw.map(r => ({
      month:         r.month,
      revenue:       parseFloat(r.revenue),
      orders:        Number(r.count),
      avgOrderValue: parseFloat(r.avg),
    })),
    categoryBreakdown: categoryRaw.map(r => ({
      category: r.category,
      revenue:  parseFloat(r.revenue),
      units:    Number(r.units),
    })),
    topProducts: topProductsRaw.map(p => ({
      id:        p.id,
      name:      p.name,
      brand:     p.brand,
      category:  p.category,
      totalSold: Number(p.totalSold),
      revenue:   parseFloat(p.revenue).toFixed(2),
    })),
    userActivity: {
      newUsersThisMonth: Number(newUsersRow?.count ?? 0),
      activeCustomers:   Number(activeRow?.count ?? 0),
    },
    revenueGrowth: Math.round(growth * 10) / 10,
    thisMonthRevenue: thisMonthRevenue.toFixed(2),
  });
};
