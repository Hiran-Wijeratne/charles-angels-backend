import { Router } from 'express';
import { z } from 'zod';
import { placeOrder, getOrders, getOrder, updateOrderStatus, cancelOrder } from '../controllers/orderController';
import { authenticate, requireAdmin, requireStaff } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const shippingAddressSchema = z.object({
  fullName:     z.string().min(2),
  phone:        z.string().min(5),
  addressLine1: z.string().min(5),
  addressLine2: z.string().optional(),
  city:         z.string().min(2),
  state:        z.string().min(2),
  zipCode:      z.string().min(3),
  country:      z.string().min(2),
});

const placeOrderSchema = z.object({
  shippingAddress: shippingAddressSchema,
  paymentMethod:   z.enum(['cod', 'card', 'wallet']).default('cod'),
  notes:           z.string().max(500).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['pending', 'processing', 'shipped', 'delivered', 'cancelled']),
});

// POST   /api/orders
router.post('/',          validate(placeOrderSchema), placeOrder);
// GET    /api/orders
router.get('/',           getOrders);
// GET    /api/orders/:id
router.get('/:id',        getOrder);
// POST   /api/orders/:id/cancel  (owner only)
router.post('/:id/cancel', cancelOrder);
// PUT    /api/orders/:id/status  (staff/admin)
router.put('/:id/status', requireStaff, validate(updateStatusSchema), updateOrderStatus);

export default router;
