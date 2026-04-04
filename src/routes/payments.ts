import { Router } from 'express';
import { z } from 'zod';
import { initiatePayment, getPaymentStatus } from '../controllers/paymentController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const paymentSchema = z.object({
  paymentMethod: z.enum(['cod', 'card', 'wallet']),
  cardDetails: z.object({
    number: z.string().length(16),
    expiry: z.string().regex(/^\d{2}\/\d{2}$/),
    cvv:    z.string().min(3).max(4),
  }).optional(),
});

// POST /api/payments/:orderId
router.post('/:orderId',  validate(paymentSchema), initiatePayment);
// GET  /api/payments/:orderId/status
router.get('/:orderId/status', getPaymentStatus);

export default router;
