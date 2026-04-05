import { Router } from 'express';
import { z } from 'zod';
import {
  getOverview, getUsers, updateUserRole,
  getAllOrders, getAllTickets, updateTicketStatus,
  updateStock, getReports,
} from '../controllers/adminController';
import { authenticate, requireAdmin, requireStaff } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();
router.use(authenticate, requireStaff); // all admin routes require at least supporting_staff

// GET  /api/admin/overview
router.get('/overview', getOverview);

// GET  /api/admin/users
// PATCH /api/admin/users/:id/role  (admin only)
router.get('/users', getUsers);
router.patch('/users/:id/role', requireAdmin, validate(z.object({ role: z.enum(['customer', 'supporting_staff', 'admin']) })), updateUserRole);

// GET  /api/admin/orders
router.get('/orders', getAllOrders);

// GET  /api/admin/tickets
// PATCH /api/admin/tickets/:id/status
router.get('/tickets', getAllTickets);
router.patch('/tickets/:id/status', validate(z.object({ status: z.enum(['open', 'in_progress', 'resolved', 'closed']) })), updateTicketStatus);

// PATCH /api/admin/products/:id/stock
router.patch('/products/:id/stock', validate(z.object({
  stockQuantity: z.number().int().min(0).optional(),
  inStock: z.boolean().optional(),
  price: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
})), updateStock);

// GET  /api/admin/reports
router.get('/reports', getReports);

export default router;
