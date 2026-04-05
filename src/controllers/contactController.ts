import { Request, Response } from 'express';
import { db } from '../db';
import { supportTickets } from '../db/schema';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const submitTicket = async (req: Request, res: Response): Promise<void> => {
  const { name, email, category, orderRef, subject, message } = req.body;

  // Link to a logged-in user if the request was authenticated
  const userId = (req as AuthRequest).user?.userId ?? null;

  const [ticket] = await db
    .insert(supportTickets)
    .values({
      userId:   userId,
      name,
      email,
      category,
      orderRef: orderRef || null,
      subject,
      message,
    })
    .returning();

  sendSuccess(res, { id: ticket.id, status: ticket.status }, 'Ticket submitted successfully', 201);
};

export const getMyTickets = async (req: AuthRequest, res: Response): Promise<void> => {
  const { eq, desc } = await import('drizzle-orm');
  const tickets = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.userId, req.user!.userId))
    .orderBy(desc(supportTickets.createdAt));

  sendSuccess(res, tickets);
};
