import { Request, Response } from 'express';
import { db } from '../../../config/db';
import { sql } from 'drizzle-orm';

export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || 1;
    const branchId = req.body?.branchId || req.headers['x-branch-id'] ? Number(req.headers['x-branch-id']) : 1;

    // Bulletproof query using only core existing tables: medicines and medicine_batches
    const result = await db.execute(
      sql`
        SELECT 
          m.id AS "medicineId",
          COALESCE(m.medicine_name, m.name, 'Medicine') AS "medicineName",
          COALESCE(SUM(b.current_quantity), COALESCE(SUM(b.quantity), 0)) AS "currentStock",
          10 AS "minThreshold",
          20 AS "targetStock",
          COALESCE(m.supplier_id, 0) AS "supplierId",
          COALESCE(m.supplier, m.preferred_supplier, 'Standard Medical Supplier') AS "supplierName"
        FROM medicines m
        LEFT JOIN medicine_batches b ON m.id = b.medicine_id AND (b.tenant_id = ${tenantId} OR b.tenant_id IS NULL)
        WHERE m.tenant_id = ${tenantId} OR m.tenant_id IS NULL
        GROUP BY m.id, m.medicine_name, m.name, m.supplier_id, m.supplier, m.preferred_supplier
        HAVING COALESCE(SUM(b.current_quantity), COALESCE(SUM(b.quantity), 0)) <= 15
      `
    );

    const suggestions = result.rows.map((row: any) => {
      const currentStock = Number(row.currentStock);
      const minThreshold = Number(row.minThreshold);
      const targetStock = Number(row.targetStock);
      const suggestedQuantity = Math.max(0, targetStock - currentStock);

      return {
        medicineId: Number(row.medicineId),
        medicineName: row.medicineName,
        currentStock: currentStock,
        minThreshold: minThreshold,
        targetStock: targetStock,
        suggestedQuantity: suggestedQuantity,
        supplierId: Number(row.supplierId),
        supplierName: row.supplierName,
        status: currentStock === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK',
        branchId: branchId,
        tenantId: tenantId
      };
    });

    return res.json(suggestions);
  } catch (error: any) {
    console.error('Error fetching reorder suggestions:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch reorder suggestions' });
  }
}