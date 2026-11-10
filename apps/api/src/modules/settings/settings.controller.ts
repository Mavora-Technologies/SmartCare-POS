import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export const getSettingsHandler = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const [tenant] = await db.select().from(schema.tenants).where(eq(schema.tenants.id, tenantId));
    return res.json(tenant || { error: 'Settings not found' });
  } catch (error) {
    console.error('Error fetching settings:', error);
    return res.status(500).json({ error: 'Failed to fetch settings' });
  }
};

export const updateSettingsHandler = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { pharmacyName } = req.body;
    
    // FIXED: Use 'tradingName' matching the actual schema definition in schema.ts
    const [updatedTenant] = await db.update(schema.tenants)
      .set({ tradingName: pharmacyName || 'Pharmacy' }) 
      .where(eq(schema.tenants.id, tenantId))
      .returning();

    return res.json({ message: 'Settings updated successfully', settings: updatedTenant });
  } catch (error) {
    console.error('Error updating settings:', error);
    return res.status(500).json({ error: 'Failed to update settings' });
  }
};

export const getNotificationsHandler = async (req: Request, res: Response) => {
  try {
    return res.json([]); 
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};

export const markNotificationReadHandler = async (req: Request, res: Response) => {
  try {
    return res.json({ message: 'Notification marked as read' });
  } catch (error) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};