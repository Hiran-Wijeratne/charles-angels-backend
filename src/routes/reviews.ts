import { Router } from 'express';
import { z } from 'zod';
import { getProductReviews, addReview, updateReview, deleteReview } from '../controllers/reviewController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

const reviewSchema = z.object({
  rating:  z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
});

// GET    /api/reviews/product/:productId
router.get('/product/:productId',           getProductReviews);
// POST   /api/reviews/product/:productId
router.post('/product/:productId', authenticate, validate(reviewSchema), addReview);
// PUT    /api/reviews/:id
router.put('/:id',                 authenticate, validate(reviewSchema), updateReview);
// DELETE /api/reviews/:id
router.delete('/:id',              authenticate, deleteReview);

export default router;
