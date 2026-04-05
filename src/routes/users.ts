import { Router } from 'express';
import { z } from 'zod';
import {
  getProfile, updateProfile, updatePassword,
  getAddresses, addAddress, updateAddress, deleteAddress,
} from '../controllers/userController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate);

const updateProfileSchema = z.object({
  name:  z.string().min(2).max(100).optional(),
  phone: z.string().max(20).optional(),
});

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword:     z.string().min(8),
});

const addressSchema = z.object({
  fullName:     z.string().min(2),
  phone:        z.string().min(5),
  addressLine1: z.string().min(5),
  addressLine2: z.string().optional(),
  city:         z.string().min(2),
  state:        z.string().min(2),
  zipCode:      z.string().min(3),
  country:      z.string().min(2),
  isDefault:    z.boolean().optional(),
});

router.get('/profile',                               getProfile);
router.put('/profile',   validate(updateProfileSchema), updateProfile);
router.patch('/profile', validate(updateProfileSchema), updateProfile);
router.put('/password', validate(updatePasswordSchema), updatePassword);

router.get('/addresses',                             getAddresses);
router.post('/addresses', validate(addressSchema),   addAddress);
router.put('/addresses/:id', validate(addressSchema), updateAddress);
router.delete('/addresses/:id',                      deleteAddress);

export default router;
