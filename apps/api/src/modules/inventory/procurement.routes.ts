import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import { recordAuditLog } from '../../utils/audit.logger';
import { getPurchaseRequests, createPurchaseRequest } from './procurement.controller';

const router = Router();

let procurementTablesReady = false;

async function ensureProcurementWorkflowTables() {
  if (procurementTablesReady) return;

  try {
    await db.execute(sql`
      ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS source_request_id INTEGER;
      ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS pr_number VARCHAR(100);
      ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS payment_terms VARCHAR(100) DEFAULT 'Net 30';
      ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS vat_tax NUMERIC(12, 2) DEFAULT 0;
      ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS grand_total NUMERIC(12, 2) DEFAULT 0;
      ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS received_quantity INTEGER DEFAULT 0;
      ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS rejected_quantity INTEGER DEFAULT 0;
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS goods_received_notes (
        id SERIAL PRIMARY KEY,
        tenant_id INTEGER NOT NULL,
        branch_id INTEGER NOT NULL,
        grn_number VARCHAR(100) NOT NULL,
        purchase_order_id INTEGER REFERENCES purchase_orders(id),
        origin_po_number VARCHAR(100),
        supplier_id INTEGER REFERENCES suppliers(id),
        supplier_name VARCHAR(255),
        vendor_delivery_note VARCHAR(120),
        inspection_notes TEXT,
        total_ordered_qty INTEGER NOT NULL DEFAULT 0,
        total_received_qty INTEGER NOT NULL DEFAULT 0,
        total_rejected_qty INTEGER NOT NULL DEFAULT 0,
        total_outstanding_qty INTEGER NOT NULL DEFAULT 0,
        accepted_valuation NUMERIC(14, 2) NOT NULL DEFAULT 0,
        verified_by_user_id INTEGER,
        verified_by VARCHAR(255),
        status VARCHAR(40) NOT NULL DEFAULT 'VERIFIED',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS goods_received_note_items (
        id SERIAL PRIMARY KEY,
        grn_id INTEGER NOT NULL REFERENCES goods_received_notes(id) ON DELETE CASCADE,
        purchase_order_item_id INTEGER,
        medicine_id INTEGER NOT NULL REFERENCES medicines(id),
        medicine_name VARCHAR(255),
        batch_number VARCHAR(100),
        expiry_date DATE,
        ordered_quantity INTEGER NOT NULL DEFAULT 0,
        received_quantity INTEGER NOT NULL DEFAULT 0,
        rejected_quantity INTEGER NOT NULL DEFAULT 0,
        outstanding_quantity INTEGER NOT NULL DEFAULT 0,
        unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
        line_total NUMERIC(14, 2) NOT NULL DEFAULT 0
      );
    `);
  } catch (e) {
    console.warn('Procurement workflow schema ensure warning:', e);
  }

  procurementTablesReady = true;
}

function resolveTenantContext(req: Request) {
  const user = (req as any).user || {};
  const tenantId = Number(user?.tenantId ?? user?.tenant_id ?? req.headers['x-tenant-id'] ?? 0);
  const branchId = Number(user?.branchId ?? user?.branch_id ?? req.headers['x-branch-id'] ?? 0);
  const userId = Number(user?.userId ?? user?.id ?? 0);
  const actorName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : '') ||
    user?.email ||
    'System Staff';

  return {
    tenantId: !isNaN(tenantId) && tenantId > 0 ? tenantId : 0,
    branchId: !isNaN(branchId) && branchId > 0 ? branchId : 0,
    userId: !isNaN(userId) && userId > 0 ? userId : 0,
    actorName: String(actorName).trim(),
  };
}

async function resolveValidBranchId(tenantId: number, requestedBranchId: number): Promise<number> {
  if (requestedBranchId > 0) {
    const res = await db.execute(sql`
      SELECT id FROM branches WHERE id = ${requestedBranchId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    if ((((res as any).rows || res || []) as any[]).length > 0) {
      return requestedBranchId;
    }
  }
  const fb = await db.execute(sql`
    SELECT id FROM branches WHERE tenant_id = ${tenantId} ORDER BY id ASC LIMIT 1;
  `);
  const row = (((fb as any).rows || fb || []) as any[])[0];
  if (!row) throw new Error('No active branch found for this pharmacy tenant.');
  return Number(row.id);
}

// 1. Purchase Requests (Existing + Approve + Convert to PO)
router.get('/', requireEnterpriseContext, getPurchaseRequests);
router.post('/', requireEnterpriseContext, createPurchaseRequest);

router.post('/requests/:id/approve', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const { tenantId, branchId: rawBranchId, userId, actorName } = resolveTenantContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context.' });

    const reqId = Number(req.params.id);
    if (isNaN(reqId) || reqId <= 0) return res.status(400).json({ error: 'Invalid purchase request ID.' });

    const prRes = await db.execute(sql`
      SELECT id, status FROM purchase_orders WHERE id = ${reqId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    const pr = (((prRes as any).rows || prRes || []) as any[])[0];
    if (!pr) return res.status(404).json({ error: 'Purchase request not found for this tenant.' });

    await db.execute(sql`
      UPDATE purchase_orders
      SET status = 'approved', approved_by = ${userId || null}
      WHERE id = ${reqId} AND tenant_id = ${tenantId};
    `);

    if (userId > 0) {
      const branchId = await resolveValidBranchId(tenantId, rawBranchId);
      await recordAuditLog({
        tenantId,
        branchId,
        userId,
        action: 'UPDATE',
        recordType: 'PURCHASE_REQUEST',
        recordId: reqId,
        details: { workflowAction: 'APPROVE', approvedBy: actorName, status: 'approved' },
      });
    }

    return res.status(200).json({ success: true, message: 'Purchase request approved.' });
  } catch (error: any) {
    console.error('APPROVE PURCHASE REQUEST ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to approve purchase request.' });
  }
});

router.post('/requests/:id/convert-to-po', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    await ensureProcurementWorkflowTables();
    const { tenantId, branchId: rawBranchId, userId, actorName } = resolveTenantContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context.' });

    const reqId = Number(req.params.id);
    if (isNaN(reqId) || reqId <= 0) return res.status(400).json({ error: 'Invalid purchase request ID.' });

    const requestedSupplierId = req.body?.supplierId ? Number(req.body.supplierId) : null;
    const paymentTerms = String(req.body?.paymentTerms || 'Net 30').trim();
    const expectedDeliveryDate = req.body?.expectedDeliveryDate
      ? String(req.body.expectedDeliveryDate).trim()
      : null;

    let createdPo: any = null;

    await db.transaction(async (tx) => {
      const prRes = await tx.execute(sql`
        SELECT * FROM purchase_orders WHERE id = ${reqId} AND tenant_id = ${tenantId} FOR UPDATE;
      `);
      const pr = (((prRes as any).rows || prRes || []) as any[])[0];
      if (!pr) throw new Error('Purchase request not found for this tenant.');

      const currentStatus = String(pr.status || '').toLowerCase();
      if (currentStatus === 'converted_to_po') {
        throw new Error('This purchase request has already been converted to a Purchase Order.');
      }
      if (currentStatus !== 'approved') {
        throw new Error('Only APPROVED purchase requests can be converted into a Purchase Order.');
      }

      const targetSupplierId = requestedSupplierId || (pr.supplier_id ? Number(pr.supplier_id) : null);
      if (!targetSupplierId) {
        throw new Error('Select a registered supplier before converting to a Purchase Order.');
      }

      const supCheck = await tx.execute(sql`
        SELECT id, company_name FROM suppliers WHERE id = ${targetSupplierId} AND tenant_id = ${tenantId} LIMIT 1;
      `);
      const supRow = (((supCheck as any).rows || supCheck || []) as any[])[0];
      if (!supRow) throw new Error('Selected supplier does not belong to this pharmacy tenant.');

      const branchId = await resolveValidBranchId(
        tenantId,
        pr.branch_id ? Number(pr.branch_id) : rawBranchId
      );

      const itemsRes = await tx.execute(sql`
        SELECT * FROM purchase_order_items WHERE purchase_order_id = ${reqId} ORDER BY id ASC;
      `);
      const prItems = (((itemsRes as any).rows || itemsRes || []) as any[]);

      let subtotal = 0;
      const normalizedLines: { medicineId: number; qty: number; unitCost: number }[] = [];

      for (const line of prItems) {
        const medId = Number(line.medicine_id);
        const qty = Math.max(1, Number(line.expected_quantity || line.quantity || 1));
        let unitCost = Number(line.expected_unit_cost || line.unit_cost || 0);

        if (unitCost <= 0 && medId > 0) {
          const priceRes = await tx.execute(sql`
            SELECT COALESCE(MAX(unit_purchase_cost), MAX(unit_selling_price), 0) AS "cost"
            FROM medicine_prices
            WHERE medicine_id = ${medId} AND tenant_id = ${tenantId};
          `);
          unitCost = Number((((priceRes as any).rows || priceRes || []) as any[])[0]?.cost || 0);
        }

        subtotal += qty * unitCost;
        normalizedLines.push({ medicineId: medId, qty, unitCost });
      }

      const vatTax = Number((subtotal * 0.16).toFixed(2));
      const grandTotal = Number((subtotal + vatTax).toFixed(2));
      const poNumber = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const originPrNumber = String(pr.po_number || `PR-${reqId}`);

      const [newPo] = await tx
        .insert(schema.purchaseOrders)
        .values({
          tenantId,
          branchId,
          supplierId: targetSupplierId,
          poNumber,
          status: 'issued',
          expectedDeliveryDate: expectedDeliveryDate || pr.expected_delivery_date || null,
          totalExpectedCost: grandTotal.toFixed(2),
          createdBy: userId || 1,
          approvedBy: userId || null,
        })
        .returning();

      await tx.execute(sql`
        UPDATE purchase_orders
        SET
          source_request_id = ${reqId},
          pr_number = ${originPrNumber},
          payment_terms = ${paymentTerms},
          vat_tax = ${vatTax.toFixed(2)},
          grand_total = ${grandTotal.toFixed(2)}
        WHERE id = ${newPo.id} AND tenant_id = ${tenantId};
      `);

      for (const nl of normalizedLines) {
        await tx.insert(schema.purchaseOrderItems).values({
          purchaseOrderId: newPo.id,
          medicineId: nl.medicineId,
          expectedQuantity: nl.qty,
          receivedQuantity: 0,
          expectedUnitCost: nl.unitCost.toFixed(2),
        });
      }

      // Mark originating Purchase Request as converted
      await tx.execute(sql`
        UPDATE purchase_orders
        SET status = 'converted_to_po'
        WHERE id = ${reqId} AND tenant_id = ${tenantId};
      `);

      if (userId > 0) {
        await recordAuditLog({
          tenantId,
          branchId,
          userId,
          action: 'UPDATE',
          recordType: 'PURCHASE_REQUEST',
          recordId: reqId,
          details: {
            workflowAction: 'CONVERT_TO_PO',
            sourceRequestId: reqId,
            sourcePrNumber: originPrNumber,
            newPurchaseOrderId: newPo.id,
            newPoNumber: poNumber,
            supplierName: supRow.company_name,
            grandTotal,
            convertedBy: actorName,
          },
        });
      }

      createdPo = {
        id: newPo.id,
        poNumber,
        sourceRequestId: reqId,
        prNumber: originPrNumber,
        supplierId: targetSupplierId,
        supplierName: supRow.company_name,
        grandTotal,
      };
    });

    return res.status(201).json({
      success: true,
      message: `Converted request into Purchase Order ${createdPo.poNumber}.`,
      purchaseOrder: createdPo,
    });
  } catch (error: any) {
    console.error('CONVERT PR TO PO ERROR:', error);
    return res.status(422).json({ error: error.message || 'Failed to convert purchase request to PO.' });
  }
});

// 2. Suppliers List (Strictly Tenant-Isolated, Zero Hardcoding)
router.get('/suppliers', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context.' });

    const supRes = await db.execute(sql`
      SELECT
        s.id,
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), ''),
          'Supplier #' || s.id::text
        ) AS "companyName",
        COALESCE(to_jsonb(s)->>'contact_person', '') AS "contactPerson",
        COALESCE(to_jsonb(s)->>'phone', '') AS "phone",
        COALESCE(to_jsonb(s)->>'email', '') AS "email",
        COALESCE(to_jsonb(s)->>'address', to_jsonb(s)->>'location', to_jsonb(s)->>'physical_address', '') AS "address",
        COALESCE(to_jsonb(s)->>'tax_pin', '') AS "taxPin",
        COALESCE(to_jsonb(s)->>'payment_terms', 'Net 30') AS "paymentTerms"
      FROM suppliers s
      WHERE s.tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(s)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
      ORDER BY "companyName" ASC;
    `);

    const rows = (((supRes as any).rows || supRes || []) as any[]).map((s: any) => ({
      id: Number(s.id),
      companyName: String(s.companyName),
      contactPerson: String(s.contactPerson || ''),
      phone: String(s.phone || ''),
      email: String(s.email || ''),
      address: String(s.address || ''),
      taxPin: String(s.taxPin || ''),
      paymentTerms: String(s.paymentTerms || 'Net 30'),
    }));

    return res.status(200).json(rows);
  } catch (error: any) {
    console.error('FETCH SUPPLIERS ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch suppliers.' });
  }
});

// 3. Purchase Orders (List + Create + Line Items)
router.get('/orders', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    await ensureProcurementWorkflowTables();
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context.' });

    const poRes = await db.execute(sql`
      SELECT
        po.id,
        po.po_number AS "poNumber",
        po.source_request_id AS "sourceRequestId",
        po.pr_number AS "prNumber",
        po.supplier_id AS "supplierId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), ''),
          'Unassigned Supplier'
        ) AS "supplierName",
        COALESCE(to_jsonb(s)->>'contact_person', '') AS "supplierContactPerson",
        COALESCE(to_jsonb(s)->>'phone', '') AS "supplierPhone",
        COALESCE(to_jsonb(s)->>'email', '') AS "supplierEmail",
        COALESCE(to_jsonb(s)->>'address', to_jsonb(s)->>'location', '') AS "supplierAddress",
        COALESCE(to_jsonb(s)->>'tax_pin', '') AS "supplierTaxPin",
        COALESCE(po.status, 'issued') AS "status",
        COALESCE(po.payment_terms, 'Net 30') AS "paymentTerms",
        po.expected_delivery_date AS "expectedDeliveryDate",
        COALESCE(po.vat_tax, 0) AS "vatTax",
        COALESCE(NULLIF(po.grand_total, 0), po.total_expected_cost, 0) AS "grandTotal",
        po.created_at AS "createdAt"
      FROM purchase_orders po
      LEFT JOIN suppliers s ON po.supplier_id = s.id AND s.tenant_id = ${tenantId}
      WHERE po.tenant_id = ${tenantId}
        AND po.po_number NOT LIKE 'PR-%'
      ORDER BY po.created_at DESC, po.id DESC;
    `);

    const orders = (((poRes as any).rows || poRes || []) as any[]);
    if (orders.length === 0) return res.status(200).json([]);

    const poIds = orders.map((o) => Number(o.id));
    const itemsRes = await db.execute(sql`
      SELECT
        poi.id,
        poi.purchase_order_id AS "purchaseOrderId",
        poi.medicine_id AS "medicineId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
          'Medicine #' || poi.medicine_id::text
        ) AS "medicineName",
        COALESCE(poi.expected_quantity, 0)::int AS "orderedQuantity",
        COALESCE(poi.received_quantity, 0)::int AS "receivedQuantity",
        COALESCE(poi.rejected_quantity, 0)::int AS "rejectedQuantity",
        GREATEST(
          0,
          COALESCE(poi.expected_quantity, 0) - COALESCE(poi.received_quantity, 0) - COALESCE(poi.rejected_quantity, 0)
        )::int AS "outstandingQuantity",
        COALESCE(poi.expected_unit_cost, 0) AS "unitCost"
      FROM purchase_order_items poi
      LEFT JOIN medicines m ON poi.medicine_id = m.id
      WHERE poi.purchase_order_id IN (${sql.join(poIds.map((id) => sql`${id}`), sql`, `)})
      ORDER BY poi.id ASC;
    `);

    const itemsByPo: { [poId: number]: any[] } = {};
    for (const it of (((itemsRes as any).rows || itemsRes || []) as any[])) {
      const pid = Number(it.purchaseOrderId);
      if (!itemsByPo[pid]) itemsByPo[pid] = [];
      itemsByPo[pid].push({
        id: Number(it.id),
        medicineId: Number(it.medicineId),
        medicineName: String(it.medicineName),
        orderedQuantity: Number(it.orderedQuantity || 0),
        receivedQuantity: Number(it.receivedQuantity || 0),
        rejectedQuantity: Number(it.rejectedQuantity || 0),
        outstandingQuantity: Number(it.outstandingQuantity || 0),
        unitCost: Number(it.unitCost || 0),
      });
    }

    const enriched = orders.map((o) => {
      const lines = itemsByPo[Number(o.id)] || [];
      const totalOrdered = lines.reduce((sum, l) => sum + l.orderedQuantity, 0);
      const totalReceived = lines.reduce((sum, l) => sum + l.receivedQuantity, 0);
      const totalRejected = lines.reduce((sum, l) => sum + l.rejectedQuantity, 0);
      const totalOutstanding = lines.reduce((sum, l) => sum + l.outstandingQuantity, 0);

      return {
        id: Number(o.id),
        poNumber: String(o.poNumber),
        sourceRequestId: o.sourceRequestId ? Number(o.sourceRequestId) : null,
        prNumber: o.prNumber ? String(o.prNumber) : null,
        supplierId: o.supplierId ? Number(o.supplierId) : null,
        supplierName: String(o.supplierName),
        supplierContactPerson: String(o.supplierContactPerson || ''),
        supplierPhone: String(o.supplierPhone || ''),
        supplierEmail: String(o.supplierEmail || ''),
        supplierAddress: String(o.supplierAddress || ''),
        supplierTaxPin: String(o.supplierTaxPin || ''),
        status: String(o.status),
        paymentTerms: String(o.paymentTerms || 'Net 30'),
        expectedDeliveryDate: o.expectedDeliveryDate || null,
        vatTax: Number(o.vatTax || 0),
        grandTotal: Number(o.grandTotal || 0),
        createdAt: o.createdAt,
        totalOrdered,
        totalReceived,
        totalRejected,
        totalOutstanding,
        items: lines,
      };
    });

    return res.status(200).json(enriched);
  } catch (error: any) {
    console.error('FETCH PURCHASE ORDERS ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch purchase orders.' });
  }
});

router.post('/orders', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    await ensureProcurementWorkflowTables();
    const { tenantId, branchId: rawBranchId, userId, actorName } = resolveTenantContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context.' });

    const supplierId = Number(req.body?.supplierId);
    const paymentTerms = String(req.body?.paymentTerms || 'Net 30').trim();
    const expectedDeliveryDate = req.body?.expectedDeliveryDate
      ? String(req.body.expectedDeliveryDate).trim()
      : null;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!supplierId || isNaN(supplierId)) {
      return res.status(400).json({ error: 'Select a valid supplier.' });
    }
    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'Purchase order requires at least one line item.' });
    }

    const branchId = await resolveValidBranchId(tenantId, rawBranchId);
    let created: any = null;

    await db.transaction(async (tx) => {
      const supRes = await tx.execute(sql`
        SELECT id, company_name FROM suppliers WHERE id = ${supplierId} AND tenant_id = ${tenantId} LIMIT 1;
      `);
      const sup = (((supRes as any).rows || supRes || []) as any[])[0];
      if (!sup) throw new Error('Supplier not found for this pharmacy tenant.');

      let subtotal = 0;
      const validLines: { medicineId: number; qty: number; unitCost: number }[] = [];

      for (const it of rawItems) {
        const medId = Number(it.medicineId);
        const qty = Math.max(1, Number(it.quantity || 1));
        const unitCost = Math.max(0, Number(it.unitCost || 0));
        if (!medId || isNaN(medId)) throw new Error('Invalid medicine selected on PO line item.');
        subtotal += qty * unitCost;
        validLines.push({ medicineId: medId, qty, unitCost });
      }

      const vatTax = Number((subtotal * 0.16).toFixed(2));
      const grandTotal = Number((subtotal + vatTax).toFixed(2));
      const poNumber = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      const [newPo] = await tx
        .insert(schema.purchaseOrders)
        .values({
          tenantId,
          branchId,
          supplierId,
          poNumber,
          status: 'issued',
          expectedDeliveryDate,
          totalExpectedCost: grandTotal.toFixed(2),
          createdBy: userId || 1,
          approvedBy: userId || 1,
        })
        .returning();

      await tx.execute(sql`
        UPDATE purchase_orders
        SET
          payment_terms = ${paymentTerms},
          vat_tax = ${vatTax.toFixed(2)},
          grand_total = ${grandTotal.toFixed(2)}
        WHERE id = ${newPo.id} AND tenant_id = ${tenantId};
      `);

      for (const vl of validLines) {
        await tx.insert(schema.purchaseOrderItems).values({
          purchaseOrderId: newPo.id,
          medicineId: vl.medicineId,
          expectedQuantity: vl.qty,
          receivedQuantity: 0,
          expectedUnitCost: vl.unitCost.toFixed(2),
        });
      }

      if (userId > 0) {
        await recordAuditLog({
          tenantId,
          branchId,
          userId,
          action: 'CREATE',
          recordType: 'PURCHASE_ORDER',
          recordId: newPo.id,
          details: { poNumber, supplierName: sup.company_name, grandTotal, createdBy: actorName },
        });
      }

      created = { id: newPo.id, poNumber, grandTotal };
    });

    return res.status(201).json({ success: true, ...created });
  } catch (error: any) {
    console.error('CREATE PURCHASE ORDER ERROR:', error);
    return res.status(422).json({ error: error.message || 'Failed to create purchase order.' });
  }
});

// 4. Goods Received Notes (List + Dock Verification from PO)
router.get('/grn', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    await ensureProcurementWorkflowTables();
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context.' });

    const grnRes = await db.execute(sql`
      SELECT
        g.id,
        g.grn_number AS "grnNumber",
        g.purchase_order_id AS "purchaseOrderId",
        COALESCE(g.origin_po_number, po.po_number, '—') AS "originPoNumber",
        g.supplier_id AS "supplierId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), ''),
          NULLIF(TRIM(g.supplier_name), ''),
          'Unassigned Supplier'
        ) AS "supplierName",
        COALESCE(to_jsonb(s)->>'contact_person', '') AS "supplierContactPerson",
        COALESCE(to_jsonb(s)->>'phone', '') AS "supplierPhone",
        COALESCE(to_jsonb(s)->>'email', '') AS "supplierEmail",
        COALESCE(to_jsonb(s)->>'address', to_jsonb(s)->>'location', '') AS "supplierAddress",
        COALESCE(to_jsonb(s)->>'tax_pin', '') AS "supplierTaxPin",
        COALESCE(g.vendor_delivery_note, '—') AS "vendorDeliveryNote",
        COALESCE(g.inspection_notes, '') AS "inspectionNotes",
        COALESCE(g.total_ordered_qty, 0)::int AS "totalOrderedQty",
        COALESCE(g.total_received_qty, 0)::int AS "totalReceivedQty",
        COALESCE(g.total_rejected_qty, 0)::int AS "totalRejectedQty",
        COALESCE(g.total_outstanding_qty, 0)::int AS "totalOutstandingQty",
        COALESCE(g.accepted_valuation, 0) AS "acceptedValuation",
        TO_CHAR(g.created_at AT TIME ZONE 'Africa/Nairobi', 'YYYY-MM-DD') AS "intakeDate",
        COALESCE(g.verified_by, 'Pharmacy Receiver') AS "verifiedBy",
        COALESCE(g.status, 'VERIFIED') AS "status"
      FROM goods_received_notes g
      LEFT JOIN purchase_orders po ON g.purchase_order_id = po.id AND po.tenant_id = ${tenantId}
      LEFT JOIN suppliers s ON g.supplier_id = s.id AND s.tenant_id = ${tenantId}
      WHERE g.tenant_id = ${tenantId}
      ORDER BY g.created_at DESC, g.id DESC;
    `);

    const grns = (((grnRes as any).rows || grnRes || []) as any[]);
    if (grns.length === 0) return res.status(200).json([]);

    const grnIds = grns.map((g) => Number(g.id));
    const lineRes = await db.execute(sql`
      SELECT
        id,
        grn_id AS "grnId",
        purchase_order_item_id AS "purchaseOrderItemId",
        medicine_id AS "medicineId",
        COALESCE(medicine_name, 'Medicine #' || medicine_id::text) AS "medicineName",
        COALESCE(batch_number, '') AS "batchNumber",
        expiry_date::text AS "expiryDate",
        COALESCE(ordered_quantity, 0)::int AS "orderedQuantity",
        COALESCE(received_quantity, 0)::int AS "receivedQuantity",
        COALESCE(rejected_quantity, 0)::int AS "rejectedQuantity",
        COALESCE(outstanding_quantity, 0)::int AS "outstandingQuantity",
        COALESCE(unit_cost, 0) AS "unitCost",
        COALESCE(line_total, 0) AS "lineTotal"
      FROM goods_received_note_items
      WHERE grn_id IN (${sql.join(grnIds.map((id) => sql`${id}`), sql`, `)})
      ORDER BY id ASC;
    `);

    const itemsByGrn: { [id: number]: any[] } = {};
    for (const l of (((lineRes as any).rows || lineRes || []) as any[])) {
      const gid = Number(l.grnId);
      if (!itemsByGrn[gid]) itemsByGrn[gid] = [];
      itemsByGrn[gid].push({
        id: Number(l.id),
        purchaseOrderItemId: l.purchaseOrderItemId ? Number(l.purchaseOrderItemId) : null,
        medicineId: Number(l.medicineId),
        medicineName: String(l.medicineName),
        batchNumber: String(l.batchNumber || ''),
        expiryDate: l.expiryDate || null,
        orderedQuantity: Number(l.orderedQuantity || 0),
        receivedQuantity: Number(l.receivedQuantity || 0),
        rejectedQuantity: Number(l.rejectedQuantity || 0),
        outstandingQuantity: Number(l.outstandingQuantity || 0),
        unitCost: Number(l.unitCost || 0),
        lineTotal: Number(l.lineTotal || 0),
      });
    }

    const result = grns.map((g) => ({
      ...g,
      id: Number(g.id),
      purchaseOrderId: g.purchaseOrderId ? Number(g.purchaseOrderId) : null,
      supplierId: g.supplierId ? Number(g.supplierId) : null,
      totalOrderedQty: Number(g.totalOrderedQty || 0),
      totalReceivedQty: Number(g.totalReceivedQty || 0),
      totalRejectedQty: Number(g.totalRejectedQty || 0),
      totalOutstandingQty: Number(g.totalOutstandingQty || 0),
      acceptedValuation: Number(g.acceptedValuation || 0),
      items: itemsByGrn[Number(g.id)] || [],
    }));

    return res.status(200).json(result);
  } catch (error: any) {
    console.error('FETCH GRN ERROR:', error);
    return res.status(500).json({ error: 'Failed to load Goods Received Notes.' });
  }
});

router.post('/grn/dock-verify', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    await ensureProcurementWorkflowTables();
    const { tenantId, branchId: rawBranchId, userId, actorName } = resolveTenantContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context.' });

    const purchaseOrderId = Number(req.body?.purchaseOrderId);
    const requestedSupplierId = req.body?.supplierId ? Number(req.body.supplierId) : null;
    const deliveryNoteRef = String(req.body?.deliveryNoteRef || '').trim();
    const inspectionNotes = req.body?.inspectionNotes ? String(req.body.inspectionNotes).trim() : null;
    const itemsPayload = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!purchaseOrderId || isNaN(purchaseOrderId)) {
      return res.status(400).json({ error: 'Select a valid Purchase Order to receive goods against.' });
    }
    if (!deliveryNoteRef) {
      return res.status(400).json({ error: 'Purveyor Delivery Note / Invoice Ref # is required.' });
    }

    let createdGrn: any = null;

    await db.transaction(async (tx) => {
      // 1. Lock the Purchase Order
      const poRes = await tx.execute(sql`
        SELECT * FROM purchase_orders WHERE id = ${purchaseOrderId} AND tenant_id = ${tenantId} FOR UPDATE;
      `);
      const po = (((poRes as any).rows || poRes || []) as any[])[0];
      if (!po) throw new Error('Originating Purchase Order not found for this tenant.');

      const branchId = await resolveValidBranchId(
        tenantId,
        po.branch_id ? Number(po.branch_id) : rawBranchId
      );

      // 2. Resolve registered supplier from database (never hardcoded)
      const supplierId = requestedSupplierId || (po.supplier_id ? Number(po.supplier_id) : null);
      if (!supplierId) {
        throw new Error('Purchase Order has no linked supplier; select a registered supplier.');
      }
      const supRes = await tx.execute(sql`
        SELECT
          id,
          COALESCE(NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''), NULLIF(TRIM(to_jsonb(s)->>'name'), ''), 'Supplier') AS "companyName",
          COALESCE(to_jsonb(s)->>'contact_person', '') AS "contactPerson",
          COALESCE(to_jsonb(s)->>'phone', '') AS "phone",
          COALESCE(to_jsonb(s)->>'email', '') AS "email",
          COALESCE(to_jsonb(s)->>'address', to_jsonb(s)->>'location', '') AS "address",
          COALESCE(to_jsonb(s)->>'tax_pin', '') AS "taxPin"
        FROM suppliers s
        WHERE s.id = ${supplierId} AND s.tenant_id = ${tenantId}
        LIMIT 1;
      `);
      const supplier = (((supRes as any).rows || supRes || []) as any[])[0];
      if (!supplier) {
        throw new Error('Selected supplier is not registered under your pharmacy tenant.');
      }

      // 3. Load PO items
      const poItemsRes = await tx.execute(sql`
        SELECT
          poi.*,
          COALESCE(NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''), NULLIF(TRIM(to_jsonb(m)->>'name'), ''), 'Medicine #' || poi.medicine_id::text) AS "medicineName"
        FROM purchase_order_items poi
        LEFT JOIN medicines m ON poi.medicine_id = m.id
        WHERE poi.purchase_order_id = ${purchaseOrderId}
        ORDER BY poi.id ASC;
      `);
      const poItems = (((poItemsRes as any).rows || poItemsRes || []) as any[]);
      if (poItems.length === 0) {
        throw new Error('Originating Purchase Order contains no line items.');
      }

      const payloadMapByPoiId = new Map<number, any>();
      const payloadMapByMedId = new Map<number, any>();
      for (const row of itemsPayload) {
        if (row.purchaseOrderItemId) payloadMapByPoiId.set(Number(row.purchaseOrderItemId), row);
        if (row.medicineId) payloadMapByMedId.set(Number(row.medicineId), row);
      }

      const grnNumber = `GRN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      let totalOrderedQty = 0;
      let totalReceivedQty = 0;
      let totalRejectedQty = 0;
      let totalRemainingPoOutstanding = 0;
      let acceptedValuation = 0;

      const grnLinesToInsert: any[] = [];

      for (const poi of poItems) {
        const poiId = Number(poi.id);
        const medId = Number(poi.medicine_id);
        const orderedQty = Number(poi.expected_quantity || 0);
        const prevReceived = Number(poi.received_quantity || 0);
        const prevRejected = Number(poi.rejected_quantity || 0);
        const prevRemaining = Math.max(0, orderedQty - prevReceived - prevRejected);

        const match = payloadMapByPoiId.get(poiId) || payloadMapByMedId.get(medId) || {};
        const receivedNow = Math.max(0, Number(match.receivedQuantity ?? match.acceptedQty ?? prevRemaining));
        const rejectedNow = Math.max(0, Number(match.rejectedQuantity ?? match.damagedQty ?? 0));

        if (receivedNow + rejectedNow > prevRemaining + 0.0001) {
          throw new Error(
            `Cannot receive/reject (${receivedNow} + ${rejectedNow}) more than remaining PO balance (${prevRemaining}) for ${poi.medicineName}.`
          );
        }

        const nextReceivedTotal = prevReceived + receivedNow;
        const nextRejectedTotal = prevRejected + rejectedNow;
        const nextOutstanding = Math.max(0, orderedQty - nextReceivedTotal - nextRejectedTotal);
        const unitCost = Number(match.unitCost ?? poi.expected_unit_cost ?? 0);
        const lineAcceptedVal = Number((receivedNow * unitCost).toFixed(2));

        totalOrderedQty += orderedQty;
        totalReceivedQty += receivedNow;
        totalRejectedQty += rejectedNow;
        totalRemainingPoOutstanding += nextOutstanding;
        acceptedValuation = Number((acceptedValuation + lineAcceptedVal).toFixed(2));

        // Update PO line item cumulative quantities
        await tx.execute(sql`
          UPDATE purchase_order_items
          SET
            received_quantity = ${nextReceivedTotal},
            rejected_quantity = ${nextRejectedTotal}
          WHERE id = ${poiId};
        `);

        // Credit inventory ONLY for accepted/received quantities (> 0)
        if (receivedNow > 0) {
          const batchNumber =
            String(match.batchNumber || '').trim() ||
            `BATCH-${grnNumber.slice(-6)}-${medId}`;
          const expiryDateStr =
            match.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(String(match.expiryDate))
              ? String(match.expiryDate)
              : new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

          const [createdBatch] = await tx
            .insert(schema.medicineBatches)
            .values({
              tenantId,
              branchId,
              medicineId: medId,
              batchNumber,
              supplierId,
              expiryDate: expiryDateStr,
              initialQuantity: receivedNow,
              currentQuantity: receivedNow,
              isQuarantined: false,
            })
            .returning();

          // Upsert inventory_balances for this tenant, branch & medicine
          const balCheck = await tx.execute(sql`
            SELECT id FROM inventory_balances
            WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} AND medicine_id = ${medId}
            LIMIT 1;
          `);
          const balRow = (((balCheck as any).rows || balCheck || []) as any[])[0];
          if (balRow) {
            await tx.execute(sql`
              UPDATE inventory_balances
              SET total_quantity = COALESCE(total_quantity, 0) + ${receivedNow}
              WHERE id = ${balRow.id};
            `);
          } else {
            await tx.insert(schema.inventoryBalances).values({
              tenantId,
              branchId,
              medicineId: medId,
              totalQuantity: receivedNow,
              reorderThreshold: 10,
              targetStockLevel: 50,
            });
          }

          if (userId > 0) {
            await tx.insert(schema.stockMovements).values({
              tenantId,
              branchId,
              medicineId: medId,
              batchId: createdBatch.id,
              userId,
              movementType: 'purchase_receipt',
              quantity: receivedNow,
              reference: grnNumber,
              notes: `GRN ${grnNumber} from PO ${po.po_number} (${supplier.companyName})`,
            });
          }
        }

        grnLinesToInsert.push({
          purchaseOrderItemId: poiId,
          medicineId: medId,
          medicineName: String(poi.medicineName),
          batchNumber: String(match.batchNumber || '').trim() || `BATCH-${grnNumber.slice(-6)}-${medId}`,
          expiryDate:
            match.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(String(match.expiryDate))
              ? String(match.expiryDate)
              : null,
          orderedQuantity: orderedQty,
          receivedQuantity: receivedNow,
          rejectedQuantity: rejectedNow,
          outstandingQuantity: nextOutstanding,
          unitCost,
          lineTotal: lineAcceptedVal,
        });
      }

      // Update Purchase Order status based on remaining outstanding balance
      const nextPoStatus = totalRemainingPoOutstanding === 0 ? 'completed' : 'partially_received';
      await tx.execute(sql`
        UPDATE purchase_orders
        SET status = ${nextPoStatus}, supplier_id = ${supplierId}
        WHERE id = ${purchaseOrderId} AND tenant_id = ${tenantId};
      `);

      const grnIns = await tx.execute(sql`
        INSERT INTO goods_received_notes (
          tenant_id, branch_id, grn_number, purchase_order_id, origin_po_number,
          supplier_id, supplier_name, vendor_delivery_note, inspection_notes,
          total_ordered_qty, total_received_qty, total_rejected_qty, total_outstanding_qty,
          accepted_valuation, verified_by_user_id, verified_by, status
        )
        VALUES (
          ${tenantId},
          ${branchId},
          ${grnNumber},
          ${purchaseOrderId},
          ${String(po.po_number)},
          ${supplierId},
          ${String(supplier.companyName)},
          ${deliveryNoteRef},
          ${inspectionNotes},
          ${totalOrderedQty},
          ${totalReceivedQty},
          ${totalRejectedQty},
          ${totalRemainingPoOutstanding},
          ${acceptedValuation.toFixed(2)},
          ${userId || null},
          ${actorName},
          'VERIFIED'
        )
        RETURNING id;
      `);
      const grnId = Number((((grnIns as any).rows || grnIns || []) as any[])[0]?.id || 0);

      for (const gl of grnLinesToInsert) {
        await tx.execute(sql`
          INSERT INTO goods_received_note_items (
            grn_id, purchase_order_item_id, medicine_id, medicine_name,
            batch_number, expiry_date, ordered_quantity, received_quantity,
            rejected_quantity, outstanding_quantity, unit_cost, line_total
          )
          VALUES (
            ${grnId},
            ${gl.purchaseOrderItemId},
            ${gl.medicineId},
            ${gl.medicineName},
            ${gl.batchNumber},
            ${gl.expiryDate}::date,
            ${gl.orderedQuantity},
            ${gl.receivedQuantity},
            ${gl.rejectedQuantity},
            ${gl.outstandingQuantity},
            ${gl.unitCost.toFixed(2)},
            ${gl.lineTotal.toFixed(2)}
          );
        `);
      }

      if (userId > 0) {
        await recordAuditLog({
          tenantId,
          branchId,
          userId,
          action: 'CREATE',
          recordType: 'GOODS_RECEIVED_NOTE',
          recordId: grnId,
          details: {
            workflowAction: 'GRN_VERIFY',
            grnNumber,
            purchaseOrderId,
            originPoNumber: po.po_number,
            supplierId,
            supplierName: supplier.companyName,
            deliveryNoteRef,
            totalOrderedQty,
            totalReceivedQty,
            totalRejectedQty,
            totalRemainingPoOutstanding,
            acceptedValuation,
            poStatus: nextPoStatus,
          },
        });
      }

      createdGrn = {
        id: grnId,
        grnNumber,
        originPoNumber: po.po_number,
        supplierName: supplier.companyName,
        totalReceivedQty,
        totalRejectedQty,
        totalOutstandingQty: totalRemainingPoOutstanding,
        poStatus: nextPoStatus,
      };
    });

    return res.status(201).json({
      success: true,
      message: `GRN ${createdGrn.grnNumber} recorded against ${createdGrn.originPoNumber}. Accepted ${createdGrn.totalReceivedQty} units into stock.`,
      grn: createdGrn,
    });
  } catch (error: any) {
    console.error('GRN DOCK VERIFY ERROR:', error);
    return res.status(422).json({ error: error.message || 'Failed to record Goods Received Note.' });
  }
});

export default router;