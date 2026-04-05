import {
  pgTable,
  serial,
  text,
  varchar,
  integer,
  numeric,
  boolean,
  timestamp,
  pgEnum,
  json,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// ─── Enums ────────────────────────────────────────────────────────────────────

export const userRoleEnum = pgEnum('user_role', ['customer', 'supporting_staff', 'admin']);
export const orderStatusEnum = pgEnum('order_status', [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);
export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'paid',
  'failed',
  'refunded',
]);

// ─── Users ────────────────────────────────────────────────────────────────────

export const users = pgTable('users', {
  id:        serial('id').primaryKey(),
  name:      varchar('name', { length: 100 }).notNull(),
  email:     varchar('email', { length: 255 }).notNull().unique(),
  password:  text('password').notNull(),
  role:      userRoleEnum('role').default('customer').notNull(),
  phone:     varchar('phone', { length: 20 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('users_email_idx').on(t.email),
]);

export const usersRelations = relations(users, ({ many }) => ({
  addresses:      many(addresses),
  cart:           many(cart),
  orders:         many(orders),
  reviews:        many(reviews),
  wishlist:       many(wishlist),
  refreshTokens:  many(refreshTokens),
  supportTickets: many(supportTickets),
}));

// ─── Addresses ────────────────────────────────────────────────────────────────

export const addresses = pgTable('addresses', {
  id:           serial('id').primaryKey(),
  userId:       integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  fullName:     varchar('full_name', { length: 100 }).notNull(),
  phone:        varchar('phone', { length: 20 }).notNull(),
  addressLine1: text('address_line1').notNull(),
  addressLine2: text('address_line2'),
  city:         varchar('city', { length: 100 }).notNull(),
  state:        varchar('state', { length: 100 }).notNull(),
  zipCode:      varchar('zip_code', { length: 20 }).notNull(),
  country:      varchar('country', { length: 100 }).notNull(),
  isDefault:    boolean('is_default').default(false).notNull(),
  createdAt:    timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('addresses_user_id_idx').on(t.userId),
]);

export const addressesRelations = relations(addresses, ({ one }) => ({
  user: one(users, { fields: [addresses.userId], references: [users.id] }),
}));

// ─── Refresh Tokens ───────────────────────────────────────────────────────────

export const refreshTokens = pgTable('refresh_tokens', {
  id:        serial('id').primaryKey(),
  userId:    integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  token:     text('token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('refresh_tokens_user_id_idx').on(t.userId),
]);

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, { fields: [refreshTokens.userId], references: [users.id] }),
}));

// ─── Products ─────────────────────────────────────────────────────────────────

export const products = pgTable('products', {
  id:             serial('id').primaryKey(),
  name:           varchar('name', { length: 255 }).notNull(),
  description:    text('description').notNull(),
  price:          numeric('price', { precision: 10, scale: 2 }).notNull(),
  originalPrice:  numeric('original_price', { precision: 10, scale: 2 }),
  category:       varchar('category', { length: 100 }).notNull(),
  brand:          varchar('brand', { length: 100 }).notNull(),
  images:         json('images').$type<string[]>().default([]).notNull(),
  sizes:          json('sizes').$type<string[]>().default([]).notNull(),
  colors:         json('colors').$type<string[]>().default([]).notNull(),
  specifications: json('specifications').$type<Record<string, string>>(),
  inStock:        boolean('in_stock').default(true).notNull(),
  stockQuantity:  integer('stock_quantity').default(0).notNull(),
  rating:         numeric('rating', { precision: 3, scale: 2 }).default('0').notNull(),
  reviewCount:    integer('review_count').default(0).notNull(),
  createdAt:      timestamp('created_at').defaultNow().notNull(),
  updatedAt:      timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('products_category_idx').on(t.category),
  index('products_brand_idx').on(t.brand),
]);

export const productsRelations = relations(products, ({ many }) => ({
  cart:       many(cart),
  orderItems: many(orderItems),
  reviews:    many(reviews),
  wishlist:   many(wishlist),
}));

// ─── Cart ─────────────────────────────────────────────────────────────────────

export const cart = pgTable('cart', {
  id:            serial('id').primaryKey(),
  userId:        integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  productId:     integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  quantity:      integer('quantity').default(1).notNull(),
  selectedSize:  varchar('selected_size', { length: 20 }),
  selectedColor: varchar('selected_color', { length: 50 }),
  createdAt:     timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('cart_user_id_idx').on(t.userId),
]);

export const cartRelations = relations(cart, ({ one }) => ({
  user:    one(users,    { fields: [cart.userId],    references: [users.id] }),
  product: one(products, { fields: [cart.productId], references: [products.id] }),
}));

// ─── Orders ──��────────────────────────────────────────────────────────────────

export const orders = pgTable('orders', {
  id:              serial('id').primaryKey(),
  userId:          integer('user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  status:          orderStatusEnum('status').default('pending').notNull(),
  total:           numeric('total', { precision: 10, scale: 2 }).notNull(),
  shippingAddress: json('shipping_address').$type<{
    fullName: string; phone: string; addressLine1: string;
    addressLine2?: string; city: string; state: string;
    zipCode: string; country: string;
  }>().notNull(),
  paymentMethod:   varchar('payment_method', { length: 50 }).default('cod').notNull(),
  paymentStatus:   paymentStatusEnum('payment_status').default('pending').notNull(),
  trackingNumber:  varchar('tracking_number', { length: 100 }),
  notes:           text('notes'),
  createdAt:       timestamp('created_at').defaultNow().notNull(),
  updatedAt:       timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('orders_user_id_idx').on(t.userId),
  index('orders_status_idx').on(t.status),
]);

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user:       one(users, { fields: [orders.userId], references: [users.id] }),
  orderItems: many(orderItems),
}));

// ─── Order Items ──────────────────────────────────────────────────────────────

export const orderItems = pgTable('order_items', {
  id:            serial('id').primaryKey(),
  orderId:       integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  productId:     integer('product_id').notNull().references(() => products.id, { onDelete: 'restrict' }),
  quantity:      integer('quantity').notNull(),
  priceAtOrder:  numeric('price_at_order', { precision: 10, scale: 2 }).notNull(),
  selectedSize:  varchar('selected_size', { length: 20 }),
  selectedColor: varchar('selected_color', { length: 50 }),
}, (t) => [
  index('order_items_order_id_idx').on(t.orderId),
]);

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order:   one(orders,   { fields: [orderItems.orderId],   references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));

// ─── Reviews ──────────────────────────────────────────────────────────────────

export const reviews = pgTable('reviews', {
  id:        serial('id').primaryKey(),
  userId:    integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  rating:    integer('rating').notNull(),
  comment:   text('comment'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('reviews_product_id_idx').on(t.productId),
  uniqueIndex('reviews_user_product_idx').on(t.userId, t.productId),
]);

export const reviewsRelations = relations(reviews, ({ one }) => ({
  user:    one(users,    { fields: [reviews.userId],    references: [users.id] }),
  product: one(products, { fields: [reviews.productId], references: [products.id] }),
}));

// ─── Support Tickets ──────────────────────────────────────────────────────────

export const ticketCategoryEnum = pgEnum('ticket_category', ['complaint', 'return', 'feedback', 'other']);
export const ticketStatusEnum   = pgEnum('ticket_status',   ['open', 'in_progress', 'resolved', 'closed']);

export const supportTickets = pgTable('support_tickets', {
  id:        serial('id').primaryKey(),
  userId:    integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  name:      varchar('name',     { length: 100 }).notNull(),
  email:     varchar('email',    { length: 255 }).notNull(),
  category:  ticketCategoryEnum('category').notNull(),
  orderRef:  varchar('order_ref', { length: 100 }),
  subject:   varchar('subject',  { length: 200 }).notNull(),
  message:   text('message').notNull(),
  status:    ticketStatusEnum('status').default('open').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('support_tickets_user_id_idx').on(t.userId),
  index('support_tickets_status_idx').on(t.status),
]);

export const supportTicketsRelations = relations(supportTickets, ({ one }) => ({
  user: one(users, { fields: [supportTickets.userId], references: [users.id] }),
}));

// ─── Wishlist ─────────────────────────────────────────────────────────────────

export const wishlist = pgTable('wishlist', {
  id:        serial('id').primaryKey(),
  userId:    integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('wishlist_user_product_idx').on(t.userId, t.productId),
]);

export const wishlistRelations = relations(wishlist, ({ one }) => ({
  user:    one(users,    { fields: [wishlist.userId],    references: [users.id] }),
  product: one(products, { fields: [wishlist.productId], references: [products.id] }),
}));
