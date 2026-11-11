import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, sql } from 'drizzle-orm';

export async function getMovements(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const rawMovements = await db.select({
      id: schema.stockMovements.id,
      reference: schema.stockMovements.reference,
      type: schema.stockMovements.movementType,
      medicineName: schema.medicines.medicineName,
      batchNumber: schema.medicineBatches.batchNumber,
      quantityChange: schema.stockMovements.quantity,
      user: sql<string>`concat(${schema.users.firstName}, ' ', ${schema.users.lastName})`,
      timestamp: schema.stockMovements.createdAt
    })
    .from(schema.stockMovements)
    .innerJoin(schema.medicines, eq(schema.stockMovements.medicineId, schema.medicines.id))
    .innerJoin(schema.medicineBatches, eq(schema.stockMovements.batchId, schema.medicineBatches.id))
    .innerJoin(schema.users, eq(schema.stockMovements.userId, schema.users.id))
    .where(eq(schema.stockMovements.tenantId, tenantId))
    .orderBy(desc(schema.stockMovements.createdAt))
    .limit(100);

    // FIXED: Map database Date object to formatted string matching frontend interface expectations
    const movements = rawMovements.map(m => ({
      ...m,
      timestamp: m.timestamp 
        ? new Date(m.timestamp).toLocaleString('en-US', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          }) 
        : new Date().toLocaleString()
    }));

    return res.json(movements);
  } catch (error) {
    console.error('Error fetching stock movements:', error);
    return res.status(500).json({ error: 'Failed to fetch stock movements' });
  }
}