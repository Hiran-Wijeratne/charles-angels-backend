import { Router } from 'express';
import { z } from 'zod';
import {
  getProducts, getProduct, compareProducts,
  createProduct, updateProduct, deleteProduct,
} from '../controllers/productController';
import { authenticate, requireStaff } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

const productSchema = z.object({
  name:           z.string().min(2).max(255),
  description:    z.string().min(10),
  price:          z.string().regex(/^\d+(\.\d{1,2})?$/),
  originalPrice:  z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  category:       z.string().min(2).max(100),
  brand:          z.string().min(2).max(100),
  images:         z.array(z.string().url()).default([]),
  sizes:          z.array(z.string()).default([]),
  colors:         z.array(z.string()).default([]),
  specifications: z.record(z.string()).optional(),
  inStock:        z.boolean().default(true),
  stockQuantity:  z.number().int().min(0).default(0),
});

// GET /api/products
router.get('/',          getProducts);
// GET /api/products/compare?ids=1,2,3
router.get('/compare',   compareProducts);
// GET /api/products/:id
router.get('/:id',       getProduct);

// Staff/admin mutations
router.post('/',   authenticate, requireStaff, validate(productSchema), createProduct);
router.put('/:id', authenticate, requireStaff, validate(productSchema.partial()), updateProduct);
router.delete('/:id', authenticate, requireStaff, deleteProduct);

export default router;
