import { Router } from 'express';
import { z } from 'zod';
import { getCart, addToCart, updateCartItem, removeFromCart, clearCart } from '../controllers/cartController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const addToCartSchema = z.object({
  productId:     z.number().int().positive(),
  quantity:      z.number().int().min(1).default(1),
  selectedSize:  z.string().max(20).optional(),
  selectedColor: z.string().max(50).optional(),
});

const updateCartSchema = z.object({
  quantity: z.number().int().min(0),
});

// GET    /api/cart
router.get('/',         getCart);
// POST   /api/cart
router.post('/',        validate(addToCartSchema), addToCart);
// PUT    /api/cart/:id
router.put('/:id',      validate(updateCartSchema), updateCartItem);
// DELETE /api/cart/clear
router.delete('/clear', clearCart);
// DELETE /api/cart/:id
router.delete('/:id',   removeFromCart);

export default router;
