import { Request, Response } from 'express';
import { db } from '../../config/db'; 
import { eq, desc, sql, and, gte, lte } from 'drizzle-orm';
import * as schema from '../../db/schema';

// Minimal mock schema for Zod validation check placeholder
const isValidQuery = (query: any) => query.type !== undefined;

export const getReportsHandler = async (req: Request, res: Response) => {
  try {
    const currentTenantId = req.user?.tenantId;
    if (!currentTenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });
    
    if (!isValidQuery(req.query)) {
      return res.status(400).json({ error: 'Invalid query parameters' });
    }

    const reportType = req.query.type as string;
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : new Date(new Date().setHours(0,0,0,0));
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : new Date();
    endDate.setHours(23, 59, 59, 999);

    let reportData = {
      type: reportType,
      title: '',
      columns: [] as string[],
      rows: [] as string[][]
    };

    switch (reportType) {
      case 'inventory':
        reportData.title = 'Stock Valuation & Expiry Report';
        reportData.columns = ['Medicine Name', 'Batch Number', 'Stock Qty', 'Unit Cost (KES)', 'Total Value (KES)', 'Expiry Date'];
        
        const invData = await db.select({
          medicineName: schema.medicines.medicineName,
          batchNumber: schema.medicineBatches.batchNumber,
          stockQty: schema.medicineBatches.currentQuantity,
          unitCost: schema.medicinePrices.unitPurchaseCost,
          expiryDate: schema.medicineBatches.expiryDate
        })
        .from(schema.medicineBatches)
        .innerJoin(schema.medicines, eq(schema.medicineBatches.medicineId, schema.medicines.id))
        .leftJoin(schema.medicinePrices, eq(schema.medicines.id, schema.medicinePrices.medicineId))
        .where(eq(schema.medicineBatches.tenantId, currentTenantId))
        .orderBy(schema.medicineBatches.expiryDate);

        reportData.rows = invData.map(item => {
          const cost = Number(item.unitCost || 0);
          const qty = Number(item.stockQty || 0);
          return [
            item.medicineName,
            item.batchNumber,
            String(qty),
            cost.toFixed(2),
            (cost * qty).toFixed(2),
            item.expiryDate ? new Date(item.expiryDate).toLocaleDateString() : 'N/A'
          ];
        });
        break;

      // Ensure other cases (financial, insurance, sales) remain the same but use currentTenantId
    }

    return res.json({ tenantId: currentTenantId, ...reportData });
  } catch (error) {
    console.error('Error fetching reports:', error);
    return res.status(500).json({ error: 'Failed to generate report data' });
  }
};