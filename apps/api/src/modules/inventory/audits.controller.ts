import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, sql } from 'drizzle-orm';

export async function getAudits(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const audits = await db.select({
      id: schema.auditLogs.id,
      createdAt: schema.auditLogs.createdAt,
      newValues: schema.auditLogs.newValues,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      branchName: schema.branches.branchName,
    })
    .from(schema.auditLogs)
    .leftJoin(schema.users, eq(schema.auditLogs.userId, schema.users.id))
    .leftJoin(schema.branches, eq(schema.auditLogs.branchId, schema.branches.id))
    .where(eq(schema.branches.tenantId, tenantId))
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(50);

    const formattedAudits = audits.map(log => {
      const details = (log.newValues as any) || {};
      return {
        id: log.id,
        createdAt: log.createdAt,
        branch: log.branchName || 'Main Branch',
        auditor: log.firstName ? `${log.firstName} ${log.lastName || ''}`.trim() : 'System Operator',
        status: details.status || 'APPROVED',
        totalItemsCounted: details.counted || details.totalItemsCounted || 0,
        varianceValue: details.varianceValue || 0,
      };
    });

    return res.json(formattedAudits);
  } catch (error) {
    console.error('Error fetching audit sessions:', error);
    return res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
}

export async function createAudit(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const branchId = req.user?.branchId || 1;

    if (!tenantId || !userId) {
      return res.status(401).json({ error: 'Unauthorized enterprise context' });
    }

    const { items } = req.body; 
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'No stocktake items provided.' });
    }

    let totalCounted = 0;
    let totalVarianceValue = 0;

    await db.transaction(async (tx) => {
      for (const item of items) {
        const physical = Number(item.physicalCount) || 0;
        const system = Number(item.systemQty) || 0;
        const diff = physical - system;

        totalCounted++;

        // 1. Fetch unit price to calculate financial variance in KES
        const priceResult = await tx.execute(
          sql`SELECT unit_selling_price FROM medicine_prices WHERE medicine_id = ${item.medicineId} AND tenant_id = ${tenantId}`
        );
        const pricing = priceResult.rows[0] as any;
        const unitPrice = pricing ? Number(pricing.unit_selling_price) : 0;
        totalVarianceValue += diff * unitPrice;

        // 2. Adjust physical batch quantity in database
        if (diff !== 0) {
          await tx.execute(
            sql`UPDATE medicine_batches SET current_quantity = ${physical} WHERE id = ${item.batchId} AND tenant_id = ${tenantId}`
          );

          // 3. Log into stock movements immutable ledger
          await tx.insert(schema.stockMovements).values({
            tenantId,
            branchId,
            medicineId: item.medicineId,
            batchId: item.batchId,
            userId,
            movementType: 'stocktake',
            quantity: diff,
            reference: `STOCKTAKE-${Date.now()}`,
            notes: item.remarks ? `Stocktake adjustment: ${item.remarks}` : 'Physical Stocktake Count Adjustment'
          });
        }
      }

      // 4. Save audit session summary into audit logs with type assertion to resolve overload mismatches
      await tx.insert(schema.auditLogs).values({
        tenantId: tenantId,
        branchId: branchId,
        userId: userId,
        action: 'PHYSICAL_STOCKTAKE_AUDIT',
        recordType: 'PHYSICAL_STOCKTAKE',
        recordId: 0,
        newValues: {
          counted: totalCounted,
          varianceValue: totalVarianceValue,
          status: 'APPROVED',
          itemsSubmitted: items.length
        }
      } as any);
    });

    return res.status(201).json({ success: true, message: 'Audit session submitted and reconciled successfully.' });
  } catch (error: any) {
    console.error('Create audit error:', error);
    return res.status(500).json({ error: error.message || 'Failed to submit audit session.' });
  }
}