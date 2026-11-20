import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import { recordAuditLog } from '../../utils/audit.logger';
import { getSalesLedger, getSaleReceiptDetail } from './sales-ledger.controller';

const router = Router();

// POS Sales & Orders Ledger routes
router.get('/ledger', requireEnterpriseContext, getSalesLedger);
router.get('/ledger/:id', requireEnterpriseContext, getSaleReceiptDetail);

router.post('/sales', requireEnterpriseContext, async (req: Request, res: Response) => {
  const { receiptNumber, paymentMethod, items, isRefund } = req.body;

  // 1. DYNAMIC SESSION EXTRACTION
  const tenantId = req.user?.tenantId;
  const branchId = req.user?.branchId || 1;
  const cashierId = req.user?.userId || 1;
  const terminalId = req.user?.terminalId || 1;

  if (!tenantId || !cashierId) {
    return res.status(401).json({ error: 'Invalid authentication context for transaction.' });
  }

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Transaction contains no items.' });
  }

  try {
    // 2. SECURE TRANSACTION INSERTS
    await db.transaction(async (tx) => {
      let calculatedSubtotal = 0;
      const validatedItems = [];

      // Authoritative Backend Validation & Row Locking
      for (const item of items) {
        if (!item.medicineId || !item.batchId || !item.quantity) {
          throw new Error('Invalid cart item structure.');
        }

        // Fetch and lock the batch for update
        const batchResult = await tx.execute(
          sql`SELECT id, medicine_id, current_quantity, is_quarantined FROM medicine_batches 
              WHERE id = ${item.batchId} AND tenant_id = ${tenantId} FOR UPDATE`
        );
        const batch = batchResult.rows[0] as any;

        if (!batch) throw new Error(`Batch ID ${item.batchId} not found in this tenant.`);
        if (Number(batch.medicine_id) !== Number(item.medicineId)) {
          throw new Error(`CRITICAL: Batch ${item.batchId} does not belong to Medicine ${item.medicineId}. Transaction aborted.`);
        }
        if (batch.is_quarantined) throw new Error(`Batch ${item.batchId} is quarantined and cannot be sold.`);

        const absoluteQty = Math.abs(Number(item.quantity));
        if (!isRefund && Number(batch.current_quantity) < absoluteQty) {
          throw new Error(`Insufficient stock for batch ${item.batchId}. Available: ${batch.current_quantity}`);
        }

        // Fetch Authoritative Price
        const pricingResult = await tx.execute(
          sql`SELECT unit_selling_price FROM medicine_prices WHERE medicine_id = ${item.medicineId} AND tenant_id = ${tenantId}`
        );
        const pricing = pricingResult.rows[0] as any;

        if (!pricing || !pricing.unit_selling_price) {
          throw new Error(`No active selling price found for medicine ${item.medicineId}.`);
        }

        const unitPrice = Number(pricing.unit_selling_price);
        const itemSubtotal = unitPrice * absoluteQty;
        calculatedSubtotal += isRefund ? -itemSubtotal : itemSubtotal;

        validatedItems.push({
          medicineId: item.medicineId,
          batchId: item.batchId,
          quantity: isRefund ? -absoluteQty : absoluteQty,
          unitPrice,
          itemSubtotal: isRefund ? -itemSubtotal : itemSubtotal,
        });
      }

      // Calculate Final Totals
      const taxRate = 0.16;
      const levyRate = 0.02;
      const combinedRate = taxRate + levyRate;
      const taxableBaseNet = calculatedSubtotal / (1 + combinedRate);
      const calculatedTax = taxableBaseNet * taxRate;

      // Create the Sale Record
      const [newSale] = await tx.insert(schema.sales).values({
        tenantId,
        branchId,
        terminalId,
        cashierId,
        receiptNumber: receiptNumber || `SRV-${Date.now()}`,
        subtotal: calculatedSubtotal.toString(),
        tax: calculatedTax.toString(),
        total: calculatedSubtotal.toString(),
        paymentStatus: isRefund ? 'refunded' : 'completed',
      }).returning();

      // Record Items & Decrement/Increment Inventory safely
      for (const vItem of validatedItems) {
        await tx.insert(schema.saleItems).values({
          saleId: newSale.id,
          medicineId: vItem.medicineId,
          batchId: vItem.batchId,
          quantity: vItem.quantity,
          unitSellingPrice: vItem.unitPrice.toString(),
          subtotal: vItem.itemSubtotal.toString(),
        });

        // Update medicine batches stock
        await tx.execute(
          sql`UPDATE medicine_batches 
              SET current_quantity = current_quantity - ${vItem.quantity} 
              WHERE id = ${vItem.batchId} AND tenant_id = ${tenantId}`
        );

        // 3. AUTOMATIC INVENTORY_BALANCES DEDUCTION IN REAL-TIME
        await tx.execute(
          sql`UPDATE inventory_balances 
              SET total_quantity = total_quantity - ${vItem.quantity} 
              WHERE medicine_id = ${vItem.medicineId} AND tenant_id = ${tenantId} AND branch_id = ${branchId}`
        );

        // Create Stock Movement Record
        await tx.insert(schema.stockMovements).values({
          tenantId,
          branchId,
          medicineId: vItem.medicineId,
          batchId: vItem.batchId,
          userId: cashierId,
          movementType: isRefund ? 'return' : 'sale',
          quantity: vItem.quantity,
          reference: newSale.receiptNumber,
          notes: isRefund ? 'Point of Sale Refund' : 'Point of Sale Transaction',
        });
      }

      // Record Payment
      await tx.insert(schema.payments).values({
        saleId: newSale.id,
        paymentMethod: paymentMethod || 'Cash',
        amount: Math.abs(calculatedSubtotal).toString(),
        status: isRefund ? 'refunded' : 'completed',
      });

      // 4. FIRE AUDIT UTILITY FOR POS SALE
      await recordAuditLog({
        tenantId: Number(tenantId),
        branchId: Number(branchId),
        userId: Number(cashierId),
        action: 'CREATE',
        recordType: 'POS_SALE',
        recordId: newSale.id,
        details: {
          receiptNumber: newSale.receiptNumber,
          totalAmount: newSale.total,
          paymentMethod,
          isRefund,
          itemsSold: validatedItems.length,
        },
      });
    });

    res.status(201).json({ success: true, message: isRefund ? 'Refund processed securely.' : 'Checkout completed securely.' });
  } catch (error: any) {
    console.error('Secure Checkout Exception:', error);
    res.status(422).json({ error: error.message || 'Transaction failed due to validation rules.' });
  }
});

export default router;