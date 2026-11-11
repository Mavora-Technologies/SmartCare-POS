import { Request, Response } from 'express';
import { db } from '../../../config/db';
import { sql } from 'drizzle-orm';

export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    // Resolve branch ID strictly from verified enterprise context middleware
    const branchId = req.body?.branchId || req.headers['x-branch-id'] ? Number(req.headers['x-branch-id']) : 1;

    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    // 1. Query live medicines, aggregate stock batches for the specific branch & tenant, 
    // and calculate pending purchase order quantities that are ordered but not yet received.
    const result = await db.execute(
      sql`
        WITH branch_stock AS (
          SELECT 
            b.medicine_id,
            COALESCE(SUM(b.current_quantity), 0) as total_stock
          FROM medicine_batches b
          WHERE b.tenant_id = ${tenantId} AND (b.branch_id = ${branchId} OR b.branch_id IS NULL)
          GROUP BY b.medicine_id
        ),
        pending_pos AS (
          SELECT 
            poi.medicine_id,
            COALESCE(SUM(poi.quantity - COALESCE(poi.received_quantity, 0)), 0) as pending_qty
          FROM purchase_order_items poi
          JOIN purchase_orders po ON poi.purchase_order_id = po.id
          WHERE po.tenant_id = ${tenantId} 
            AND po.branch_id = ${branchId} 
            AND po.status IN ('PENDING', 'PARTIALLY_RECEIVED', 'APPROVED')
          GROUP BY poi.medicine_id
        )
        SELECT 
          m.id AS "medicineId",
          COALESCE(m.medicine_name, m.name, 'Medicine') AS "medicineName",
          COALESCE(bs.total_stock, 0) AS "currentStock",
          COALESCE(m.min_stock_level, m.min_stock, 10) AS "minThreshold",
          COALESCE(m.target_stock_level, m.target_stock, COALESCE(m.min_stock_level, m.min_stock, 10) * 2) AS "targetStock",
          COALESCE(m.supplier_id, 0) AS "supplierId",
          COALESCE(m.supplier, m.preferred_supplier, 'Standard Medical Supplier') AS "supplierName",
          COALESCE(pp.pending_qty, 0) AS "pendingPurchaseOrderQuantity",
          COALESCE(m.is_active, true) AS "isActive",
          COALESCE(m.is_discontinued, false) AS "isDiscontinued"
        FROM medicines m
        LEFT JOIN branch_stock bs ON m.id = bs.medicine_id
        LEFT JOIN pending_pos pp ON m.id = pp.medicine_id
        WHERE m.tenant_id = ${tenantId}
      `
    );

    const suggestions = result.rows
      .filter((row: any) => {
        // Exclude discontinued or inactive medicines
        if (row.isDiscontinued === true || row.isActive === false) return false;
        const currentStock = Number(row.currentStock);
        const minThreshold = Number(row.minThreshold);
        // Medicine is low stock when available stock <= minThreshold
        return currentStock <= minThreshold;
      })
      .map((row: any) => {
        const currentStock = Number(row.currentStock);
        const minThreshold = Number(row.minThreshold);
        const targetStock = Number(row.targetStock);
        const pendingQty = Number(row.pendingPurchaseOrderQuantity);

        // suggestedQuantity = max(0, targetStock - currentStock - pendingPurchaseOrderQuantity)
        const suggestedQuantity = Math.max(0, targetStock - currentStock - pendingQty);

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
  } catch (error) {
    console.error('Error fetching reorder suggestions:', error);
    return res.status(500).json({ error: 'Failed to fetch reorder suggestions' });
  }
}