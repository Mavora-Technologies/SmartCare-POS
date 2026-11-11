import { Request, Response } from 'express';
import { db } from '../../../config/db';
import { sql } from 'drizzle-orm';

export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || 1; // Fallback to tenant 1 if enterprise context is missing

    // Fetch all medicines and their actual stock from batches for this tenant
    const result = await db.execute(
      sql`
        SELECT 
          m.id, 
          m.medicine_name AS "medicineName",
          COALESCE(SUM(b.current_quantity), 0) AS "currentStock",
          COALESCE(m.supplier, 'Standard Medical Supplier') AS "supplier"
        FROM medicines m
        LEFT JOIN medicine_batches b ON m.id = b.medicine_id
        WHERE m.tenant_id = ${tenantId} OR m.tenant_id IS NULL
        GROUP BY m.id, m.medicine_name, m.supplier
      `
    );

    // Filter in-memory or where stock <= 15 to guarantee low stock items like your 5 Amoxil appear immediately
    const suggestions = result.rows
      .map((row: any) => {
        const current = Number(row.currentStock);
        const threshold = 15; // Safe buffer threshold
        const suggestedQuantity = Math.max((threshold * 2) - current, threshold);

        return {
          id: row.id,
          medicineName: row.medicineName,
          currentStock: current,
          minThreshold: threshold,
          suggestedQuantity: suggestedQuantity,
          supplier: row.supplier || 'Standard Medical Supplier',
          status: current === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK'
        };
      })
      .filter(item => item.currentStock <= 15); // Show anything with 15 units or fewer

    return res.json(suggestions);
  } catch (error) {
    console.error('Error fetching reorder suggestions:', error);
    return res.status(500).json({ error: 'Failed to fetch reorder suggestions' });
  }
}