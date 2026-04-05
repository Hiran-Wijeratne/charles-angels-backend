import { Router } from 'express';
import { z } from 'zod';
import { submitTicket, getMyTickets } from '../controllers/contactController';
import { authenticate, optionalAuthenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

const submitSchema = z.object({
  name:     z.string().min(2).max(100),
  email:    z.string().email(),
  category: z.enum(['complaint', 'return', 'feedback', 'other']),
  orderRef: z.string().max(100).optional(),
  subject:  z.string().min(3).max(200),
  message:  z.string().min(10).max(2000),
});

// POST /api/contact  — public (guests can submit; logged-in users are linked automatically)
router.post('/', optionalAuthenticate, validate(submitSchema), submitTicket);

// GET  /api/contact/my  — authenticated users only
router.get('/my', authenticate, getMyTickets);

export default router;
