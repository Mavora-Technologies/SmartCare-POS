import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc, ilike } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

// --- GET ALL MEDICINES ---
export async function getMedicines(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const statusQuery = typeof req.query.status === 'string' ? req.query.status : 'ACTIVE';
    const isArchived = statusQuery === 'ARCHIVED';

    const data = await db.select({
      id: schema.medicines.id,
      medicineName: schema.medicines.medicineName,
      genericName: schema.medicines.genericName,
      category: schema.medicineCategories.name,
      sku: schema.medicines.sku,
      imageUrl: schema.medicines.imageUrl,
      isArchived: schema.medicines.isArchived,
      price: schema.medicinePrices.unitSellingPrice,
      stock: schema.inventoryBalances.totalQuantity,
    })
    .from(schema.medicines)
    .leftJoin(schema.medicineCategories, eq(schema.medicines.categoryId, schema.medicineCategories.id))
    .leftJoin(schema.medicinePrices, eq(schema.medicines.id, schema.medicinePrices.medicineId))
    .leftJoin(schema.inventoryBalances, eq(schema.medicines.id, schema.inventoryBalances.medicineId))
    .where(
      and(
        eq(schema.medicines.tenantId, tenantId),
        eq(schema.medicines.isArchived, isArchived)
      )
    )
    .orderBy(desc(schema.medicines.createdAt));

    // Map back to the UI's expected 'status' string
    const formattedData = data.map(med => ({
      ...med,
      status: med.isArchived ? 'ARCHIVED' : 'ACTIVE'
    }));

    return res.status(200).json(formattedData);
  } catch (error: any) {
    console.error('GET MEDICINES ERROR:', error);
    return res.status(500).json({ error: 'Internal Server Error fetching medicines' });
  }
}

// --- CREATE MEDICINE ---
export async function createMedicine(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId || (req.user as any)?.id || 1;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    const { medicineName, genericName, category, sku, price, stock, imageUrl } = req.body;

    // 1. Smart Category Lookup (Find or Create)
    let categoryId = null;
    if (category) {
      const existingCats = await db.select().from(schema.medicineCategories).where(
        and(eq(schema.medicineCategories.tenantId, tenantId), ilike(schema.medicineCategories.name, category))
      );
      if (existingCats.length > 0) {
        categoryId = existingCats[0].id;
      } else {
        const [newCat] = await db.insert(schema.medicineCategories).values({
          tenantId, name: category
        }).returning();
        categoryId = newCat.id;
      }
    }

    // 2. Insert Medicine
    const [newMed] = await db.insert(schema.medicines).values({
      tenantId,
      categoryId,
      medicineName,
      genericName,
      sku,
      imageUrl: imageUrl || `/${medicineName.replace(/\s+/g, '')}.jpg`,
      isArchived: false
    } as any).returning();

    // 3. Insert Pricing
    if (price) {
      await db.insert(schema.medicinePrices).values({
        medicineId: newMed.id,
        tenantId,
        branchId,
        unitSellingPrice: String(price),
      });
    }

    // 4. Insert Initial Stock
    if (stock) {
      await db.insert(schema.inventoryBalances).values({
        medicineId: newMed.id,
        tenantId,
        branchId,
        totalQuantity: Number(stock),
      });
    }

    // DYNAMIC AUDIT TRAIL RECORDING
    await recordAuditLog({
      tenantId,
      branchId,
      userId: Number(userId),
      action: 'CREATE',
      recordType: 'MEDICINE',
      recordId: newMed.id,
      details: { medicineName, genericName, category, sku, price, stock }
    });

    return res.status(201).json({ success: true, medicine: newMed });
  } catch (error: any) {
    console.error('CREATE MEDICINE ERROR:', error);
    return res.status(500).json({ error: 'Failed to add medicine' });
  }
}

// --- UPDATE MEDICINE & STOCK ---
export async function updateMedicine(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || 1;
    const userId = req.user?.userId || (req.user as any)?.id || 1;
    
    // Safely extract branchId from headers to update local branch stock
    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    const { id } = req.params;
    const medicineId = Number(id);
    const { medicineName, genericName, category, sku, price, stock, imageUrl, status } = req.body;

    // Smart Category Lookup for Updates
    let categoryId = null;
    if (category) {
      const existingCats = await db.select().from(schema.medicineCategories).where(
        and(eq(schema.medicineCategories.tenantId, tenantId), ilike(schema.medicineCategories.name, category))
      );
      if (existingCats.length > 0) {
        categoryId = existingCats[0].id;
      } else {
        const [newCat] = await db.insert(schema.medicineCategories).values({
          tenantId, name: category
        }).returning();
        categoryId = newCat.id;
      }
    }

    // Update base medicine details
    const isArchived = status === 'ARCHIVED';
    await db.update(schema.medicines)
      .set({ medicineName, genericName, categoryId, sku, imageUrl, isArchived } as any)
      .where(eq(schema.medicines.id, medicineId));

    // Update pricing if provided
    if (price !== undefined && price !== null) {
      await db.update(schema.medicinePrices)
        .set({ unitSellingPrice: String(price) })
        .where(eq(schema.medicinePrices.medicineId, medicineId));
    }

    // Update Stock Level (Stock Take)
    if (stock !== undefined && stock !== null) {
      const existingInventory = await db.select().from(schema.inventoryBalances).where(
        and(
          eq(schema.inventoryBalances.medicineId, medicineId),
          eq(schema.inventoryBalances.branchId, branchId)
        )
      );

      if (existingInventory.length > 0) {
        await db.update(schema.inventoryBalances)
          .set({ totalQuantity: Number(stock) })
          .where(
            and(
              eq(schema.inventoryBalances.medicineId, medicineId),
              eq(schema.inventoryBalances.branchId, branchId)
            )
          );
      } else {
        await db.insert(schema.inventoryBalances).values({
          medicineId,
          tenantId,
          branchId,
          totalQuantity: Number(stock),
        });
      }
    }

    // DYNAMIC AUDIT TRAIL RECORDING
    await recordAuditLog({
      tenantId: Number(tenantId),
      branchId,
      userId: Number(userId),
      action: 'UPDATE',
      recordType: 'MEDICINE',
      recordId: medicineId,
      details: { medicineName, genericName, category, sku, price, stock, status }
    });

    return res.json({ success: true, message: 'Medicine and inventory updated successfully' });
  } catch (error: any) {
    console.error('UPDATE MEDICINE ERROR:', error);
    return res.status(500).json({ error: 'Failed to update medicine details and stock.' });
  }
}

// --- DELETE / ARCHIVE MEDICINE ---
export async function deleteMedicine(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || 1;
    const userId = req.user?.userId || (req.user as any)?.id || 1;
    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    const { id } = req.params;
    const medicineId = Number(id);
    
    // Check if sales exist (Archiving logic)
    const existingSales = await db.select().from(schema.saleItems).where(eq(schema.saleItems.medicineId, medicineId));
    
    if (existingSales.length > 0) {
      await db.update(schema.medicines).set({ isArchived: true } as any).where(eq(schema.medicines.id, medicineId));
      
      // Audit trail for archival action
      await recordAuditLog({
        tenantId: Number(tenantId),
        branchId,
        userId: Number(userId),
        action: 'UPDATE',
        recordType: 'MEDICINE_ARCHIVE',
        recordId: medicineId,
        details: { reason: 'Linked to past sales transactions, safely archived.' }
      });

      return res.status(400).json({ message: "Action Denied: This medicine is linked to past sales transactions and has been safely archived instead of deleted." });
    }

    // Hard delete if no sales exist
    await db.delete(schema.inventoryBalances).where(eq(schema.inventoryBalances.medicineId, medicineId));
    await db.delete(schema.medicinePrices).where(eq(schema.medicinePrices.medicineId, medicineId));
    await db.delete(schema.medicines).where(eq(schema.medicines.id, medicineId));

    // Audit trail for permanent deletion
    await recordAuditLog({
      tenantId: Number(tenantId),
      branchId,
      userId: Number(userId),
      action: 'DELETE',
      recordType: 'MEDICINE',
      recordId: medicineId,
      details: { actionType: 'Permanent deletion' }
    });

    return res.json({ success: true, message: 'Medicine deleted permanently' });
  } catch (error: any) {
    console.error('DELETE MEDICINE ERROR:', error);
    return res.status(500).json({ error: 'Failed to delete medicine' });
  }
}