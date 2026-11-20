import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import { recordAuditLog } from '../../utils/audit.logger';
import { getSalesLedger, getSaleReceiptDetail } from './sales-ledger.controller';

const router = Router();

let posColumnsReady = false;

async function ensurePosSalesColumns() {
  if (posColumnsReady) return;
  try {
    await db.execute(sql`
      ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_name VARCHAR(255);
      ALTER TABLE sales ADD COLUMN IF NOT EXISTS prescription_id INTEGER;
      ALTER TABLE sales ADD COLUMN IF NOT EXISTS sale_channel VARCHAR(64) DEFAULT 'Over The Counter (OTC)';
    `);
  } catch {
    // Non-blocking if managed externally
  }
  posColumnsReady = true;
}

// POS Sales & Orders Ledger routes
router.get('/ledger', requireEnterpriseContext, getSalesLedger);
router.get('/ledger/:id', requireEnterpriseContext, getSaleReceiptDetail);

// Active Prescriptions Queue for POS Checkout (Strictly Tenant-Isolated)
router.get('/active-prescriptions', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = Number(req.user?.tenantId || 0);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context.' });
    }

    const rxRes = await db.execute(sql`
      SELECT
        p.id,
        p.branch_id AS "branchId",
        p.patient_id AS "patientId",
        COALESCE(
          NULLIF(TRIM(p.patient_name), ''),
          NULLIF(TRIM(pt.name), ''),
          'Patient #' || p.patient_id::text
        ) AS "patientName",
        COALESCE(NULLIF(TRIM(pt.phone), ''), '') AS "patientPhone",
        COALESCE(NULLIF(TRIM(p.prescriber_name), ''), 'Prescriber') AS "prescriberName",
        COALESCE(NULLIF(TRIM(p.facility), ''), '') AS "facility",
        COALESCE(p.status, 'PENDING_VERIFICATION') AS "status",
        COALESCE(p.dispensing_status, 'pending') AS "dispensingStatus",
        p.notes,
        p.created_at AS "createdAt"
      FROM prescriptions p
      LEFT JOIN patients pt ON p.patient_id = pt.id AND pt.tenant_id = ${tenantId}
      WHERE p.tenant_id = ${tenantId}
        AND LOWER(COALESCE(p.dispensing_status, 'pending')) NOT IN ('dispensed', 'completed', 'cancelled')
        AND UPPER(COALESCE(p.status, 'PENDING')) NOT IN ('DISPENSED', 'COMPLETED', 'CANCELLED')
      ORDER BY p.created_at DESC
      LIMIT 100;
    `);

    const rxRows = (((rxRes as any).rows || rxRes || []) as any[]);
    if (rxRows.length === 0) {
      return res.status(200).json({ prescriptions: [] });
    }

    const rxIds = rxRows.map((r) => Number(r.id));

    // Fetch all items for these prescriptions along with the earliest-expiring (FEFO) available batch & selling price
    const itemsRes = await db.execute(sql`
      SELECT
        pi.id,
        pi.prescription_id AS "prescriptionId",
        pi.medicine_id AS "medicineId",
        COALESCE(
          NULLIF(TRIM(pi.medicine_name), ''),
          NULLIF(TRIM(m.medicine_name), ''),
          'Medicine #' || pi.medicine_id::text
        ) AS "medicineName",
        pi.prescribed_quantity AS "prescribedQuantity",
        COALESCE(pi.instructions, pi.directions, '') AS "instructions",
        (
          SELECT mb.id
          FROM medicine_batches mb
          WHERE mb.medicine_id = pi.medicine_id
            AND mb.tenant_id = ${tenantId}
            AND COALESCE(mb.current_quantity, 0) > 0
            AND COALESCE(mb.is_quarantined, FALSE) = FALSE
          ORDER BY mb.expiry_date ASC, mb.id ASC
          LIMIT 1
        ) AS "fefoBatchId",
        (
          SELECT mb.batch_number
          FROM medicine_batches mb
          WHERE mb.medicine_id = pi.medicine_id
            AND mb.tenant_id = ${tenantId}
            AND COALESCE(mb.current_quantity, 0) > 0
            AND COALESCE(mb.is_quarantined, FALSE) = FALSE
          ORDER BY mb.expiry_date ASC, mb.id ASC
          LIMIT 1
        ) AS "fefoBatchNumber",
        (
          SELECT mb.current_quantity
          FROM medicine_batches mb
          WHERE mb.medicine_id = pi.medicine_id
            AND mb.tenant_id = ${tenantId}
            AND COALESCE(mb.current_quantity, 0) > 0
            AND COALESCE(mb.is_quarantined, FALSE) = FALSE
          ORDER BY mb.expiry_date ASC, mb.id ASC
          LIMIT 1
        ) AS "availableStock",
        COALESCE(
          (
            SELECT MAX(mp.unit_selling_price)
            FROM medicine_prices mp
            WHERE mp.medicine_id = pi.medicine_id AND mp.tenant_id = ${tenantId}
          ),
          0
        ) AS "unitPrice"
      FROM prescription_items pi
      LEFT JOIN medicines m ON pi.medicine_id = m.id AND m.tenant_id = ${tenantId}
      WHERE pi.prescription_id IN (${sql.join(rxIds.map((id) => sql`${id}`), sql`, `)})
      ORDER BY pi.id ASC;
    `);

    const itemsByRx: { [rxId: number]: any[] } = {};
    for (const item of (((itemsRes as any).rows || itemsRes || []) as any[])) {
      const pid = Number(item.prescriptionId);
      if (!itemsByRx[pid]) itemsByRx[pid] = [];
      itemsByRx[pid].push({
        id: Number(item.id),
        medicineId: Number(item.medicineId),
        medicineName: String(item.medicineName),
        prescribedQuantity: Number(item.prescribedQuantity || 1),
        instructions: String(item.instructions || ''),
        fefoBatchId: item.fefoBatchId ? Number(item.fefoBatchId) : null,
        fefoBatchNumber: item.fefoBatchNumber ? String(item.fefoBatchNumber) : null,
        availableStock: Number(item.availableStock || 0),
        unitPrice: Number(item.unitPrice || 0),
      });
    }

    const prescriptions = rxRows.map((r) => ({
      id: Number(r.id),
      branchId: Number(r.branchId),
      patientId: Number(r.patientId),
      patientName: String(r.patientName),
      patientPhone: String(r.patientPhone || ''),
      prescriberName: String(r.prescriberName || ''),
      facility: String(r.facility || ''),
      status: String(r.status),
      dispensingStatus: String(r.dispensingStatus),
      notes: r.notes || null,
      createdAt: r.createdAt,
      items: itemsByRx[Number(r.id)] || [],
    }));

    return res.status(200).json({ prescriptions });
  } catch (error: any) {
    console.error('POS ACTIVE PRESCRIPTIONS ERROR:', error);
    return res.status(500).json({ error: 'Failed to load active prescriptions.' });
  }
});

// Secure POS Checkout (Supports Walk-In Customer Name, Service Channel & Active Prescription Dispensing)
router.post('/sales', requireEnterpriseContext, async (req: Request, res: Response) => {
  const {
    receiptNumber,
    paymentMethod,
    items,
    isRefund,
    customerName,
    prescriptionId,
    saleChannel,
  } = req.body;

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

  const cleanCustomerName = String(customerName || '').trim().slice(0, 255) || 'Walk-in Patient';
  const cleanChannel =
    String(saleChannel || '').toLowerCase().includes('deliver')
      ? 'Delivery'
      : 'Over The Counter (OTC)';
  const linkedRxId = prescriptionId && !isNaN(Number(prescriptionId)) ? Number(prescriptionId) : null;

  try {
    await ensurePosSalesColumns();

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
          sql`SELECT unit_selling_price FROM medicine_prices WHERE medicine_id = ${item.medicineId} AND tenant_id = ${tenantId} LIMIT 1`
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
      const taxableBaseNet = calculatedSubtotal / (1 + taxRate);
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

      // Persist Customer Name, Sale Channel & Linked Prescription ID on the Sale
      await tx.execute(sql`
        UPDATE sales
        SET
          customer_name = ${cleanCustomerName},
          sale_channel = ${cleanChannel},
          prescription_id = ${linkedRxId}
        WHERE id = ${newSale.id} AND tenant_id = ${tenantId};
      `);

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
          movementType: isRefund ? 'return' : linkedRxId ? 'dispensing' : 'sale',
          quantity: vItem.quantity,
          reference: newSale.receiptNumber,
          notes: isRefund
            ? `POS Refund (${cleanCustomerName})`
            : linkedRxId
              ? `POS Prescription #${linkedRxId} Dispensed (${cleanCustomerName})`
              : `POS Sale (${cleanCustomerName})`,
        });
      }

      // Record Payment
      await tx.insert(schema.payments).values({
        saleId: newSale.id,
        paymentMethod: paymentMethod || 'Cash',
        amount: Math.abs(calculatedSubtotal).toString(),
        status: isRefund ? 'refunded' : 'completed',
      });

      // 4. BIDIRECTIONAL PRESCRIPTION SYNC: Mark Active Prescription as DISPENSED & Log Dispensing Record
      if (linkedRxId && !isRefund) {
        const rxCheck = await tx.execute(sql`
          SELECT id FROM prescriptions WHERE id = ${linkedRxId} AND tenant_id = ${tenantId} LIMIT 1;
        `);
        if ((((rxCheck as any).rows || rxCheck || []) as any[]).length > 0) {
          await tx.execute(sql`
            UPDATE prescriptions
            SET status = 'DISPENSED', dispensing_status = 'dispensed'
            WHERE id = ${linkedRxId} AND tenant_id = ${tenantId};
          `);

          await tx.insert(schema.dispensingRecords).values({
            tenantId,
            prescriptionId: linkedRxId,
            dispenserId: cashierId,
          });
        }
      }

      // 5. FIRE AUDIT UTILITY FOR POS SALE
      await recordAuditLog({
        tenantId: Number(tenantId),
        branchId: Number(branchId),
        userId: Number(cashierId),
        action: 'CREATE',
        recordType: 'POS_SALE',
        recordId: newSale.id,
        details: {
          receiptNumber: newSale.receiptNumber,
          customerName: cleanCustomerName,
          saleChannel: cleanChannel,
          prescriptionId: linkedRxId,
          totalAmount: newSale.total,
          paymentMethod,
          isRefund,
          itemsSold: validatedItems.length,
        },
      });
    });

    res.status(201).json({
      success: true,
      message: isRefund
        ? 'Refund processed securely.'
        : linkedRxId
          ? `Prescription #${linkedRxId} dispensed and paid securely.`
          : 'Checkout completed securely.',
    });
  } catch (error: any) {
    console.error('Secure Checkout Exception:', error);
    res.status(422).json({ error: error.message || 'Transaction failed due to validation rules.' });
  }
});

export default router;