import { Router } from 'express';
import { z } from 'zod';
import { getWishlist, addToWishlist, removeFromWishlist } from '../controllers/wishlistController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const addSchema = z.object({ productId: z.number().int().positive() });

// GET    /api/wishlist
router.get('/',                    getWishlist);
// POST   /api/wishlist
router.post('/',   validate(addSchema), addToWishlist);
// DELETE /api/wishlist/:productId
router.delete('/:productId',       removeFromWishlist);

export default router;
