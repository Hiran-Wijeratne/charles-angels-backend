import { Request, Response } from 'express';
import { eq, ilike, and, gte, lte, sql, inArray, asc, desc } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import { db } from '../db';
import { products } from '../db/schema';
import { sendSuccess, sendError, sendPaginated } from '../utils/response';

export const getProducts = async (req: Request, res: Response): Promise<void> => {
  const {
    search, category, brand, minPrice, maxPrice,
    inStock, sort = 'createdAt', order = 'desc',
    page = '1', limit = '12',
  } = req.query as Record<string, string>;

  const pageNum  = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10)));
  const offset   = (pageNum - 1) * limitNum;

  const conditions = [];
  if (search)   conditions.push(ilike(products.name, `%${search}%`));
  if (category) conditions.push(eq(products.category, category));
  if (brand)    conditions.push(eq(products.brand, brand));
  if (minPrice) conditions.push(gte(products.price, minPrice));
  if (maxPrice) conditions.push(lte(products.price, maxPrice));
  if (inStock === 'true') conditions.push(eq(products.inStock, true));

  const where = conditions.length ? and(...conditions) : undefined;

  const allowedSort: Record<string, AnyColumn> = {
    createdAt: products.createdAt,
    price:     products.price,
    rating:    products.rating,
    name:      products.name,
  };
  const sortCol = allowedSort[sort] ?? products.createdAt;
  const orderFn = order === 'asc' ? asc(sortCol) : desc(sortCol);

  const [rows, [{ count }]] = await Promise.all([
    db.select().from(products).where(where).orderBy(orderFn).limit(limitNum).offset(offset),
    db.select({ count: sql<number>`count(*)` }).from(products).where(where),
  ]);

  sendPaginated(res, rows, Number(count), pageNum, limitNum);
};

export const getProduct = async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const [product] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!product) { sendError(res, 'Product not found', 404); return; }
  sendSuccess(res, product);
};

export const compareProducts = async (req: Request, res: Response): Promise<void> => {
  const ids = (req.query.ids as string)?.split(',').map(Number).filter(Boolean);
  if (!ids?.length || ids.length > 4) {
    sendError(res, 'Provide between 1 and 4 product IDs via ?ids=1,2,3', 400);
    return;
  }
  const rows = await db.select().from(products).where(inArray(products.id, ids));
  sendSuccess(res, rows);
};

export const createProduct = async (req: Request, res: Response): Promise<void> => {
  const [product] = await db.insert(products).values(req.body).returning();
  sendSuccess(res, product, 'Product created', 201);
};

export const updateProduct = async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const [product] = await db
    .update(products)
    .set({ ...req.body, updatedAt: new Date() })
    .where(eq(products.id, id))
    .returning();
  if (!product) { sendError(res, 'Product not found', 404); return; }
  sendSuccess(res, product, 'Product updated');
};

export const deleteProduct = async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const deleted = await db.delete(products).where(eq(products.id, id)).returning();
  if (!deleted.length) { sendError(res, 'Product not found', 404); return; }
  sendSuccess(res, null, 'Product deleted');
};
