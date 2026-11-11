import { Request, Response } from 'express';
import { db } from '../../../config/db';
import { sql } from 'drizzle-orm';

export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    const result = await db.execute(
      sql`
        SELECT 
          m.id, 
          COALESCE(m.medicine_name, m.name, 'Medicine') AS "medicineName",
          COALESCE(SUM(b.current_quantity), SUM(b.quantity), 0) AS "currentStock",
          COALESCE(m.supplier, 'Standard Medical Supplier') AS "supplier"
        FROM medicines m
        LEFT JOIN medicine_batches b ON m.id = b.medicine_id AND b.tenant_id = ${tenantId}
        WHERE m.tenant_id = ${tenantId}
        GROUP BY m.id, m.medicine_name, m.name, m.supplier
        HAVING COALESCE(SUM(b.current_quantity), SUM(b.quantity), 0) <= 20
      `
    );

    const suggestions = result.rows.map((row: any) => {
      const current = Number(row.currentStock);
      const threshold = 15;
      const suggestedQuantity = Math.max((threshold * 2) - current, threshold);

      return {
        id: row.id,
        medicineName: row.medicineName,
        currentStock: current,
        minThreshold: threshold,
        suggestedQuantity: suggestedQuantity,
        supplier: row.supplier,
        status: current === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK'
      };
    });

    return res.json(suggestions);
  } catch (error) {
    console.error('Error fetching reorder suggestions:', error);
    return res.status(500).json({ error: 'Failed to fetch reorder suggestions' });
  }
}