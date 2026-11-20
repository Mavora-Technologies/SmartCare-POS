import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

function resolveTenantId(req: Request): number {
  const user = (req as any).user || {};
  const raw = Number(user?.tenantId ?? user?.tenant_id ?? req.body?.tenantId ?? 0);
  return !isNaN(raw) && raw > 0 ? raw : 0;
}

function buildSalesDatePredicate(range: string, startDate?: string, endDate?: string) {
  const r = (range || 'ALL').toUpperCase();

  if (
    r === 'CUSTOM' &&
    startDate &&
    endDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(startDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(endDate)
  ) {
    return sql`AND (s.created_at AT TIME ZONE 'Africa/Nairobi')::date >= ${startDate}::date AND (s.created_at AT TIME ZONE 'Africa/Nairobi')::date <= ${endDate}::date`;
  }

  if (r === '1D') {
    return sql`AND (s.created_at AT TIME ZONE 'Africa/Nairobi')::date = (NOW() AT TIME ZONE 'Africa/Nairobi')::date`;
  }

  if (r === '1D_PREV') {
    return sql`AND (s.created_at AT TIME ZONE 'Africa/Nairobi')::date = ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '1 day')::date`;
  }

  if (r === '7D') {
    return sql`AND (s.created_at AT TIME ZONE 'Africa/Nairobi')::date >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '6 days')::date`;
  }

  if (r === '30D') {
    return sql`AND (s.created_at AT TIME ZONE 'Africa/Nairobi')::date >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '29 days')::date`;
  }

  return sql``;
}

export async function getSalesLedger(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    }

    const range = String(req.query.range || 'ALL');
    const branchParam = String(req.query.branch || 'All Branch Locations').trim();
    const channelParam = String(req.query.channel || 'All Service Channels').trim();
    const paymentParam = String(req.query.paymentMethod || 'ALL').trim().toUpperCase();
    const search = String(req.query.q || '').trim().toLowerCase();
    const startDate = req.query.startDate ? String(req.query.startDate).trim() : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate).trim() : undefined;

    // 1. Load real tenant branches
    let branches: { id: number; name: string }[] = [];
    try {
      const bRes = await db.execute(sql`
        SELECT
          b.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
            NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
            'Branch #' || b.id::text
          ) AS "name"
        FROM branches b
        WHERE b.tenant_id = ${tenantId}
        ORDER BY b.id ASC;
      `);
      branches = (((bRes as any).rows || bRes || []) as any[]).map((b: any) => ({
        id: Number(b.id),
        name: String(b.name),
      }));
    } catch {
      branches = [];
    }

    const branchNameById: { [id: number]: string } = {};
    for (const b of branches) branchNameById[b.id] = b.name;

    const matchedBranch =
      branchParam && !branchParam.toLowerCase().includes('all')
        ? branches.find((b) => b.name.toLowerCase() === branchParam.toLowerCase()) || null
        : null;

    const dateFilter = buildSalesDatePredicate(range, startDate, endDate);
    const branchFilter = matchedBranch ? sql`AND s.branch_id = ${matchedBranch.id}` : sql``;

    // 2. Query all tenant sales with cashier & payment method metadata
    const salesRes = await db.execute(sql`
      SELECT
        s.id,
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'invoice_number'), ''),
          'SALE-' || s.id::text
        ) AS "receiptNumber",
        s.branch_id AS "branchId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
          NULLIF(TRIM(CONCAT(COALESCE(to_jsonb(u)->>'first_name', ''), ' ', COALESCE(to_jsonb(u)->>'last_name', ''))), ''),
          NULLIF(TRIM(to_jsonb(u)->>'email'), ''),
          'POS Cashier'
        ) AS "cashierName",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
          NULLIF(TRIM(to_jsonb(c)->>'full_name'), ''),
          NULLIF(TRIM(to_jsonb(c)->>'name'), ''),
          'Walk-in Patient'
        ) AS "customerName",
        CASE
          WHEN LOWER(COALESCE(NULLIF(TRIM(to_jsonb(s)->>'sale_channel'), ''), NULLIF(TRIM(to_jsonb(s)->>'channel'), ''), 'otc')) LIKE '%deliver%'
            THEN 'Delivery'
          ELSE 'Over The Counter (OTC)'
        END AS "channel",
        UPPER(COALESCE(
          (
            SELECT p.payment_method
            FROM payments p
            WHERE p.sale_id = s.id
            ORDER BY p.id ASC
            LIMIT 1
          ),
          NULLIF(TRIM(to_jsonb(s)->>'payment_method'), ''),
          'CASH'
        )) AS "paymentMethod",
        COALESCE((to_jsonb(s)->>'subtotal')::numeric, (to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, 0) AS "subtotal",
        COALESCE((to_jsonb(s)->>'tax_amount')::numeric, (to_jsonb(s)->>'vat_amount')::numeric, 0) AS "taxAmount",
        COALESCE((to_jsonb(s)->>'discount_amount')::numeric, (to_jsonb(s)->>'discount')::numeric, 0) AS "discountAmount",
        COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0) AS "totalAmount",
        UPPER(COALESCE(NULLIF(TRIM(to_jsonb(s)->>'status'), ''), NULLIF(TRIM(to_jsonb(s)->>'payment_status'), ''), 'COMPLETED')) AS "status",
        (
          SELECT COUNT(*)::int
          FROM sale_items si
          WHERE si.sale_id = s.id
        ) AS "itemCount",
        s.created_at AS "createdAt"
      FROM sales s
      LEFT JOIN users u ON s.cashier_id = u.id AND u.tenant_id = ${tenantId}
      LEFT JOIN customers c ON NULLIF(to_jsonb(s)->>'customer_id', '')::int = c.id AND c.tenant_id = ${tenantId}
      WHERE s.tenant_id = ${tenantId}
        ${dateFilter}
        ${branchFilter}
      ORDER BY s.created_at DESC, s.id DESC
      LIMIT 300;
    `);

    let rows = (((salesRes as any).rows || salesRes || []) as any[]).map((r: any) => ({
      id: Number(r.id),
      receiptNumber: String(r.receiptNumber),
      branchId: r.branchId ? Number(r.branchId) : null,
      branchName:
        r.branchId && branchNameById[Number(r.branchId)]
          ? branchNameById[Number(r.branchId)]
          : 'Main Branch',
      cashierName: String(r.cashierName || 'POS Cashier'),
      customerName: String(r.customerName || 'Walk-in Patient'),
      channel: String(r.channel || 'Over The Counter (OTC)'),
      paymentMethod: String(r.paymentMethod || 'CASH'),
      subtotal: Number(r.subtotal || 0),
      taxAmount: Number(r.taxAmount || 0),
      discountAmount: Number(r.discountAmount || 0),
      totalAmount: Number(r.totalAmount || 0),
      status: String(r.status || 'COMPLETED'),
      itemCount: Number(r.itemCount || 0),
      createdAt: r.createdAt,
    }));

    // Filter by channel, payment method, and search query
    const chLower = channelParam.toLowerCase();
    if (chLower.includes('delivery')) {
      rows = rows.filter((r) => r.channel === 'Delivery');
    } else if (chLower.includes('otc') || chLower.includes('over the counter')) {
      rows = rows.filter((r) => r.channel === 'Over The Counter (OTC)');
    }

    if (paymentParam !== 'ALL') {
      rows = rows.filter((r) => r.paymentMethod.toUpperCase().includes(paymentParam));
    }

    if (search) {
      rows = rows.filter(
        (r) =>
          r.receiptNumber.toLowerCase().includes(search) ||
          r.customerName.toLowerCase().includes(search) ||
          r.cashierName.toLowerCase().includes(search) ||
          r.branchName.toLowerCase().includes(search)
      );
    }

    const activeSales = rows.filter(
      (r) => !['VOID', 'VOIDED', 'CANCELLED'].includes(r.status.toUpperCase())
    );
    const totalRevenue = activeSales.reduce((sum, r) => sum + r.totalAmount, 0);
    const totalTax = activeSales.reduce((sum, r) => sum + r.taxAmount, 0);
    const avgBasket = activeSales.length > 0 ? totalRevenue / activeSales.length : 0;

    return res.status(200).json({
      kpis: {
        totalRevenue: Number(totalRevenue.toFixed(2)),
        totalOrders: activeSales.length,
        avgBasket: Number(avgBasket.toFixed(2)),
        totalTax: Number(totalTax.toFixed(2)),
      },
      availableBranches: ['All Branch Locations', ...branches.map((b) => b.name)],
      sales: rows,
    });
  } catch (error: any) {
    console.error('SALES LEDGER FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load POS sales ledger.' });
  }
}

export async function getSaleReceiptDetail(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    }

    const saleId = Number(req.params.id);
    if (isNaN(saleId) || saleId <= 0) {
      return res.status(400).json({ error: 'Invalid sale ID.' });
    }

    // Verify strict tenant ownership
    const checkRes = await db.execute(sql`
      SELECT id FROM sales WHERE id = ${saleId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    if ((((checkRes as any).rows || checkRes || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Sale record not found for this pharmacy tenant.' });
    }

    const itemsRes = await db.execute(sql`
      SELECT
        si.id,
        si.medicine_id AS "medicineId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
          'Medicine #' || si.medicine_id::text
        ) AS "medicineName",
        COALESCE(NULLIF(TRIM(to_jsonb(m)->>'sku'), ''), '') AS "sku",
        COALESCE(si.quantity, 0) AS "quantity",
        COALESCE(
          NULLIF((to_jsonb(si)->>'unit_price')::numeric, 0),
          CASE WHEN COALESCE(si.quantity, 0) > 0 THEN (COALESCE(si.subtotal, 0) / si.quantity) ELSE 0 END
        ) AS "unitPrice",
        COALESCE(si.subtotal, 0) AS "subtotal"
      FROM sale_items si
      LEFT JOIN medicines m ON si.medicine_id = m.id
      WHERE si.sale_id = ${saleId}
      ORDER BY si.id ASC;
    `);

    const items = (((itemsRes as any).rows || itemsRes || []) as any[]).map((i: any) => ({
      id: Number(i.id),
      medicineId: Number(i.medicineId),
      medicineName: String(i.medicineName),
      sku: String(i.sku || ''),
      quantity: Number(i.quantity || 0),
      unitPrice: Number(i.unitPrice || 0),
      subtotal: Number(i.subtotal || 0),
    }));

    return res.status(200).json({ saleId, items });
  } catch (error: any) {
    console.error('SALE RECEIPT DETAIL ERROR:', error);
    return res.status(500).json({ error: 'Failed to load sale line items.' });
  }
}