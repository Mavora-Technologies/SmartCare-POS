import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getStockMovements(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    // Fetch movements joined with medicines, batches, and users for full descriptive context
    const movements = await db.select({
      id: schema.stockMovements.id,
      reference: schema.stockMovements.reference,
      type: schema.stockMovements.movementType,
      medicineName: schema.medicines.medicineName,
      batchNumber: schema.medicineBatches.batchNumber,
      quantityChange: schema.stockMovements.quantity,
      user: schema.users.firstName, // Can format full name or use fallback
      lastName: schema.users.lastName,
      timestamp: schema.stockMovements.createdAt,
    })
    .from(schema.stockMovements)
    .leftJoin(schema.medicines, eq(schema.stockMovements.medicineId, schema.medicines.id))
    .leftJoin(schema.medicineBatches, eq(schema.stockMovements.batchId, schema.medicineBatches.id))
    .leftJoin(schema.users, eq(schema.stockMovements.userId, schema.users.id))
    .where(eq(schema.stockMovements.tenantId, tenantId))
    .orderBy(desc(schema.stockMovements.createdAt));

    // Format fields to match frontend interface exactly
    const formatted = movements.map(m => ({
      id: m.id,
      reference: m.reference || `REF-${m.id}`,
      type: mapMovementType(m.type),
      medicineName: m.medicineName || 'Unknown Medicine',
      batchNumber: m.batchNumber || 'N/A',
      quantityChange: m.quantityChange,
      user: m.user ? `${m.user} ${m.lastName || ''}`.trim() : 'System Operator',
      timestamp: m.timestamp ? new Date(m.timestamp).toLocaleString() : 'Just now'
    }));

    return res.status(200).json(formatted);
  } catch (error) {
    console.error('Fetch stock movements error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

// Map database enum values to UI badge labels
function mapMovementType(dbType: string): 'RECEIVE' | 'SALE' | 'ADJUSTMENT' | 'QUARANTINE' {
  switch (dbType?.toLowerCase()) {
    case 'purchase_receipt':
    case 'opening_stock':
      return 'RECEIVE';
    case 'sale':
    case 'dispensing':
      return 'SALE';
    case 'adjustment':
    case 'stocktake':
    case 'branch_transfer':
      return 'ADJUSTMENT';
    case 'quarantine':
    case 'damage':
    case 'expiry':
    case 'recall':
      return 'QUARANTINE';
    default:
      return 'ADJUSTMENT';
  }
}