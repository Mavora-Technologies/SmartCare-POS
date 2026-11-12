import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

export async function getNotifications(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    const notifications = await db.select().from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.tenantId, tenantId),
          eq(schema.notifications.branchId, branchId)
        )
      )
      .orderBy(desc(schema.notifications.createdAt));

    return res.json(notifications);
  } catch (error: any) {
    console.error('NOTIFICATIONS FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

export async function toggleReadStatus(req: Request, res: Response) {
  try {
    const { id } = req.params;
    
    // Fetch current status to toggle it
    const [current] = await db.select().from(schema.notifications).where(eq(schema.notifications.id, Number(id)));
    if (!current) return res.status(404).json({ error: 'Notification not found' });

    await db.update(schema.notifications)
      .set({ isRead: !current.isRead } as any)
      .where(eq(schema.notifications.id, Number(id)));

    return res.json({ success: true, isRead: !current.isRead });
  } catch (error: any) {
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

export async function markAllAsRead(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    await db.update(schema.notifications)
      .set({ isRead: true } as any)
      .where(
        and(
          eq(schema.notifications.tenantId, tenantId),
          eq(schema.notifications.branchId, branchId)
        )
      );

    return res.json({ success: true });
  } catch (error: any) {
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}