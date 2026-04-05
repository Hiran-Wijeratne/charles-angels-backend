import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';

import authRoutes      from './routes/auth';
import userRoutes      from './routes/users';
import productRoutes   from './routes/products';
import cartRoutes      from './routes/cart';
import orderRoutes     from './routes/orders';
import reviewRoutes    from './routes/reviews';
import wishlistRoutes  from './routes/wishlist';
import dashboardRoutes from './routes/dashboard';
import paymentRoutes   from './routes/payments';
import contactRoutes   from './routes/contact';
import adminRoutes     from './routes/admin';
import uploadRoutes    from './routes/upload';
import { errorHandler, notFound } from './middleware/errorHandler';

const app  = express();
const PORT = process.env.PORT ?? 5000;

// ─── Security & Parsing ───────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin:      process.env.CLIENT_URL ?? 'http://localhost:3000',
  credentials: true,
  methods:     ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',      authRoutes);
app.use('/api/users',     userRoutes);
app.use('/api/products',  productRoutes);
app.use('/api/cart',      cartRoutes);
app.use('/api/orders',    orderRoutes);
app.use('/api/reviews',   reviewRoutes);
app.use('/api/wishlist',  wishlistRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/payments',  paymentRoutes);
app.use('/api/contact',   contactRoutes);
app.use('/api/admin',     adminRoutes);
app.use('/api/upload',    uploadRoutes);

// ─── Error Handling ───────────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
  console.log(`📦 Environment: ${process.env.NODE_ENV ?? 'development'}`);
});

export default app;
