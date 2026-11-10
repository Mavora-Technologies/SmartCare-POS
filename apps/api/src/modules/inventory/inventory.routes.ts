import { Router, Request, Response } from 'express';
import { db } from '../../config/db'; 
import * as schema from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/batches', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const allBatches = await db.select().from(schema.medicineBatches).where(eq(schema.medicineBatches.tenantId, tenantId));
    
    // Explicitly query medicines and prices for this tenant
    const allMedicines = await db.select().from(schema.medicines).where(eq(schema.medicines.tenantId, tenantId));
    const allPrices = await db.select().from(schema.medicinePrices).where(eq(schema.medicinePrices.tenantId, tenantId));

    const mappedBatches = allBatches.map((batch: typeof schema.medicineBatches.$inferSelect) => {
      const med = allMedicines.find(m => m.id === batch.medicineId);
      const pricing = allPrices.find(p => p.medicineId === batch.medicineId);

      return {
        id: batch.id,
        tenantId: batch.tenantId,
        branchId: batch.branchId,
        medicineId: batch.medicineId, // CRITICAL: Exposing real medicine ID
        batchNumber: batch.batchNumber,
        currentQuantity: batch.currentQuantity,
        initialQuantity: batch.initialQuantity,
        expiryDate: batch.expiryDate,
        manufacturingDate: batch.manufacturingDate,
        receivedDate: batch.receivedDate,
        isQuarantined: batch.isQuarantined,
        supplierId: batch.supplierId,
        medicineName: med ? med.medicineName : 'Unknown',
        genericName: med ? med.genericName : null,
        sku: med ? med.sku : null,
        sellingPrice: pricing ? Number(pricing.unitSellingPrice) : null, // Authoritative price from DB
        purchaseCost: pricing ? Number(pricing.unitPurchaseCost) : null,
      };
    });

    return res.json(mappedBatches);
  } catch (error: any) {
    console.error('Inventory batches fetch error:', error);
    return res.status(500).json({ error: 'Failed to fetch authoritative inventory batches.' });
  }
});

export default router;