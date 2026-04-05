/**
 * TypeScript types inferred directly from the Drizzle schema.
 * Use these instead of hand-writing row types.
 */
import {
  users, addresses, refreshTokens,
  products, cart, orders, orderItems,
  reviews, wishlist,
} from './index';

// ─── Select (read) types ──────────────────────────────────────────────────────
export type User          = typeof users.$inferSelect;
export type Address       = typeof addresses.$inferSelect;
export type RefreshToken  = typeof refreshTokens.$inferSelect;
export type Product       = typeof products.$inferSelect;
export type CartItem      = typeof cart.$inferSelect;
export type Order         = typeof orders.$inferSelect;
export type OrderItem     = typeof orderItems.$inferSelect;
export type Review        = typeof reviews.$inferSelect;
export type WishlistItem  = typeof wishlist.$inferSelect;

// ─── Insert (create) types ────────────────────────────────────────────────────
export type NewUser         = typeof users.$inferInsert;
export type NewAddress      = typeof addresses.$inferInsert;
export type NewProduct      = typeof products.$inferInsert;
export type NewCartItem     = typeof cart.$inferInsert;
export type NewOrder        = typeof orders.$inferInsert;
export type NewOrderItem    = typeof orderItems.$inferInsert;
export type NewReview       = typeof reviews.$inferInsert;
export type NewWishlistItem = typeof wishlist.$inferInsert;

// ─── Partial update types ─────────────────────────────────────────────────────
export type UpdateProduct = Partial<Omit<NewProduct, 'id'>>;
export type UpdateOrder   = Partial<Omit<NewOrder,   'id'>>;
export type UpdateUser    = Partial<Omit<NewUser,    'id' | 'email' | 'password'>>;
