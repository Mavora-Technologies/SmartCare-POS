import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let etimsTablesInitialized = false;

async function ensureEtimsTables() {
  if (etimsTablesInitialized) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS etims_device_settings (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL UNIQUE,
      kra_pin VARCHAR(32),
      business_name VARCHAR(255),
      oscu_vscu_mode VARCHAR(20) NOT NULL DEFAULT 'OSCU',
      bhf_id VARCHAR(16),
      device_serial_number VARCHAR(120),
      api_base_url TEXT,
      cmc_key TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      updated_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS etims_tax_codes (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      tax_type_code VARCHAR(16) NOT NULL,
      label VARCHAR(150) NOT NULL,
      rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
      applies_to VARCHAR(150),
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_etims_tax_code_tenant
    ON etims_tax_codes (tenant_id, tax_type_code);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS etims_invoices (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      sale_id INTEGER,
      original_etims_invoice_id INTEGER,
      document_type VARCHAR(30) NOT NULL DEFAULT 'SALE_INVOICE',
      internal_invoice_number VARCHAR(80) NOT NULL,
      etims_cu_invoice_number VARCHAR(120),
      cu_serial_number VARCHAR(120),
      receipt_signature TEXT,
      qr_code_url TEXT,
      customer_name VARCHAR(255),
      customer_pin VARCHAR(32),
      taxable_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      exempt_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      vat_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      transmission_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
      kra_result_code VARCHAR(32),
      kra_result_msg TEXT,
      credit_note_reason TEXT,
      raw_response JSONB,
      fiscalized_at TIMESTAMP,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_etims_invoices_tenant_date
    ON etims_invoices (tenant_id, created_at DESC);
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_etims_sale_invoice
    ON etims_invoices (tenant_id, sale_id)
    WHERE document_type = 'SALE_INVOICE' AND sale_id IS NOT NULL;
  `);

  etimsTablesInitialized = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? req.body?.tenantId ?? 0);
  const rawBranch = Number(user?.branchId ?? req.body?.branchId ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 0);

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    branchId: !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null,
    userId: !isNaN(rawUser) && rawUser > 0 ? rawUser : null,
  };
}

function resolvePeriodBounds(req: Request) {
  const now = new Date();
  const periodTypeRaw = String(req.query.periodType || 'MONTHLY').toUpperCase();
  const periodType = ['MONTHLY', 'QUARTERLY', 'ANNUAL'].includes(periodTypeRaw)
    ? periodTypeRaw
    : 'MONTHLY';

  const yearRaw = Number(req.query.year || now.getFullYear());
  const year = !isNaN(yearRaw) && yearRaw >= 2020 && yearRaw <= 2100 ? yearRaw : now.getFullYear();

  const monthRaw = Number(req.query.month || now.getMonth() + 1);
  const month = !isNaN(monthRaw) && monthRaw >= 1 && monthRaw <= 12 ? monthRaw : now.getMonth() + 1;

  const quarterRaw = Number(req.query.quarter || Math.ceil(month / 3));
  const quarter = !isNaN(quarterRaw) && quarterRaw >= 1 && quarterRaw <= 4 ? quarterRaw : 1;

  let startMonth = month;
  let endMonthExclusive = month + 1;
  let endYear = year;
  let periodLabel = `${String(month).padStart(2, '0')}/${year}`;

  if (periodType === 'QUARTERLY') {
    startMonth = (quarter - 1) * 3 + 1;
    endMonthExclusive = startMonth + 3;
    periodLabel = `Q${quarter}/${year}`;
  } else if (periodType === 'ANNUAL') {
    startMonth = 1;
    endMonthExclusive = 13;
    periodLabel = `FY ${year}`;
  }

  if (endMonthExclusive > 12) {
    endMonthExclusive -= 12;
    endYear += 1;
  }

  const startDate = `${year}-${String(startMonth).padStart(2, '0')}-01`;
  const endDate = `${endYear}-${String(endMonthExclusive).padStart(2, '0')}-01`;

  // KRA VAT-3 statutory due date is the 20th day of the month following the tax period
  const dueDate = `${endYear}-${String(endMonthExclusive).padStart(2, '0')}-20`;

  const rawBranchFilter = String(req.query.branchId || 'ALL');
  const branchFilterId =
    rawBranchFilter !== 'ALL' && !isNaN(Number(rawBranchFilter)) && Number(rawBranchFilter) > 0
      ? Number(rawBranchFilter)
      : null;

  return {
    periodType,
    year,
    month,
    quarter,
    startDate,
    endDate,
    dueDate,
    periodLabel,
    branchFilterId,
  };
}

function maskSecret(val: string | null): string | null {
  if (!val) return null;
  if (val.length <= 4) return '••••';
  return `••••••••${val.slice(-4)}`;
}

async function computeEtimsPeriodData(tenantId: number, bounds: ReturnType<typeof resolvePeriodBounds>) {
  const { startDate, endDate, branchFilterId } = bounds;

  // 1. Load tenant device settings + fallback tenant business profile from DB
  const settingsRes = await db.execute(sql`
    SELECT * FROM etims_device_settings
    WHERE tenant_id = ${tenantId}
    LIMIT 1;
  `);
  const deviceRow = (((settingsRes as any).rows || settingsRes || []) as any[])[0] || null;

  let tenantProfile: { businessName: string | null; kraPin: string | null } = {
    businessName: null,
    kraPin: null,
  };
  try {
    const tRes = await db.execute(sql`
      SELECT
        COALESCE(
          NULLIF(TRIM(to_jsonb(t)->>'business_name'), ''),
          NULLIF(TRIM(to_jsonb(t)->>'name'), '')
        ) AS "businessName",
        COALESCE(
          NULLIF(TRIM(to_jsonb(t)->>'kra_pin'), ''),
          NULLIF(TRIM(to_jsonb(t)->>'tax_pin'), '')
        ) AS "kraPin"
      FROM tenants t
      WHERE t.id = ${tenantId}
      LIMIT 1;
    `);
    const tRow = (((tRes as any).rows || tRes || []) as any[])[0];
    if (tRow) {
      tenantProfile = {
        businessName: tRow.businessName || null,
        kraPin: tRow.kraPin || null,
      };
    }
  } catch {
    // Tenants table structure may vary; continue safely
  }

  // 2. Load real tenant branches strictly scoped to tenant_id
  let branches: any[] = [];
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
    branches = (((bRes as any).rows || bRes || []) as any[]).map((b) => ({
      id: Number(b.id),
      name: String(b.name),
    }));
  } catch {
    // Graceful fallback if tenant has no branches table rows yet
  }

  // Validate branch filter belongs to this tenant
  if (branchFilterId !== null && branches.length > 0) {
    const ownsBranch = branches.some((b) => b.id === branchFilterId);
    if (!ownsBranch) {
      throw Object.assign(new Error('Unauthorized branch filter for this pharmacy tenant.'), { statusCode: 403 });
    }
  }

  // 3. Load tenant tax codes strictly from PostgreSQL
  const taxCodesRes = await db.execute(sql`
    SELECT
      id,
      tax_type_code AS "code",
      label,
      rate_percent AS "ratePercent",
      applies_to AS "appliesTo"
    FROM etims_tax_codes
    WHERE tenant_id = ${tenantId} AND is_active = TRUE
    ORDER BY tax_type_code ASC;
  `);
  const taxCodes = (((taxCodesRes as any).rows || taxCodesRes || []) as any[]).map((tc) => ({
    id: Number(tc.id),
    code: String(tc.code),
    label: String(tc.label),
    ratePercent: Number(tc.ratePercent || 0),
    appliesTo: tc.appliesTo || null,
  }));

  // 4. Load tenant POS sales in period for Output VAT & transmission queue
  let periodSales: any[] = [];
  try {
    const salesRes = await db.execute(sql`
      SELECT
        s.id,
        (to_jsonb(s)->>'branch_id') AS "branchId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), ''),
          'SALE-' || s.id::text
        ) AS "invoiceNumber",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '')
        ) AS "customerName",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_pin'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'customer_kra_pin'), '')
        ) AS "customerPin",
        COALESCE(
          (to_jsonb(s)->>'total_amount')::numeric,
          (to_jsonb(s)->>'grand_total')::numeric,
          (to_jsonb(s)->>'total')::numeric,
          0
        ) AS "totalAmount",
        COALESCE(
          (to_jsonb(s)->>'tax_amount')::numeric,
          (to_jsonb(s)->>'vat_amount')::numeric,
          (to_jsonb(s)->>'tax')::numeric,
          0
        ) AS "vatAmount",
        COALESCE(
          (to_jsonb(s)->>'subtotal')::numeric,
          (to_jsonb(s)->>'sub_total')::numeric,
          0
        ) AS "subtotal",
        s.created_at AS "createdAt"
      FROM sales s
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= ${startDate}::date
        AND s.created_at < ${endDate}::date
        AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('cancelled', 'void', 'draft')
      ORDER BY s.created_at DESC
      LIMIT 500;
    `);
    const rawSales: any[] = ((salesRes as any).rows || salesRes || []) as any[];
    periodSales = rawSales
      .filter((s) => {
        if (!branchFilterId) return true;
        return Number(s.branchId || 0) === branchFilterId;
      })
      .map((s) => {
        const total = Number(s.totalAmount || 0);
        const vat = Number(s.vatAmount || 0);
        // Derive taxable base strictly from persisted VAT when VAT > 0; otherwise classify as Exempt/Zero-Rated
        const netExVat = Math.max(0, Number((total - vat).toFixed(2)));
        const taxableBase = vat > 0 ? netExVat : 0;
        const exemptBase = vat > 0 ? 0 : total;
        return {
          id: Number(s.id),
          branchId: s.branchId ? Number(s.branchId) : null,
          invoiceNumber: String(s.invoiceNumber),
          customerName: s.customerName || null,
          customerPin: s.customerPin || null,
          totalAmount: total,
          vatAmount: vat,
          taxableBase,
          exemptBase,
          createdAt: s.createdAt,
        };
      });
  } catch (salesErr: any) {
    console.warn('eTIMS period sales lookup warning:', salesErr.message);
  }

  // 5. Load persisted eTIMS invoice & credit note transmission records in period
  const etimsRes = await db.execute(sql`
    SELECT
      e.id,
      e.branch_id AS "branchId",
      e.sale_id AS "saleId",
      e.original_etims_invoice_id AS "originalEtimsInvoiceId",
      e.document_type AS "documentType",
      e.internal_invoice_number AS "internalInvoiceNumber",
      e.etims_cu_invoice_number AS "etimsCuInvoiceNumber",
      e.cu_serial_number AS "cuSerialNumber",
      e.receipt_signature AS "receiptSignature",
      e.qr_code_url AS "qrCodeUrl",
      e.customer_name AS "customerName",
      e.customer_pin AS "customerPin",
      e.taxable_amount AS "taxableAmount",
      e.exempt_amount AS "exemptAmount",
      e.vat_amount AS "vatAmount",
      e.total_amount AS "totalAmount",
      e.transmission_status AS "transmissionStatus",
      e.kra_result_code AS "kraResultCode",
      e.kra_result_msg AS "kraResultMsg",
      e.credit_note_reason AS "creditNoteReason",
      e.fiscalized_at AS "fiscalizedAt",
      e.created_at AS "createdAt"
    FROM etims_invoices e
    WHERE e.tenant_id = ${tenantId}
      AND e.created_at >= ${startDate}::date
      AND e.created_at < ${endDate}::date
    ORDER BY e.created_at DESC
    LIMIT 500;
  `);

  const persistedEtims: any[] = (((etimsRes as any).rows || etimsRes || []) as any[])
    .filter((e) => (!branchFilterId ? true : Number(e.branchId || 0) === branchFilterId))
    .map((e) => ({
      ...e,
      id: Number(e.id),
      saleId: e.saleId ? Number(e.saleId) : null,
      originalEtimsInvoiceId: e.originalEtimsInvoiceId ? Number(e.originalEtimsInvoiceId) : null,
      taxableAmount: Number(e.taxableAmount || 0),
      exemptAmount: Number(e.exemptAmount || 0),
      vatAmount: Number(e.vatAmount || 0),
      totalAmount: Number(e.totalAmount || 0),
    }));

  const etimsBySaleId: { [saleId: number]: any } = {};
  for (const row of persistedEtims) {
    if (row.documentType === 'SALE_INVOICE' && row.saleId) {
      etimsBySaleId[row.saleId] = row;
    }
  }

  // Merge sales with persisted eTIMS rows into the unified Electronic Transmission Feed
  const pendingSaleFeed = periodSales
    .filter((s) => !etimsBySaleId[s.id])
    .map((s) => ({
      id: `sale-${s.id}`,
      etimsId: null,
      saleId: s.id,
      originalEtimsInvoiceId: null,
      documentType: 'SALE_INVOICE',
      internalInvoiceNumber: s.invoiceNumber,
      etimsCuInvoiceNumber: null,
      cuSerialNumber: null,
      receiptSignature: null,
      qrCodeUrl: null,
      customerName: s.customerName,
      customerPin: s.customerPin,
      taxableAmount: s.taxableBase,
      exemptAmount: s.exemptBase,
      vatAmount: s.vatAmount,
      totalAmount: s.totalAmount,
      transmissionStatus: 'PENDING',
      kraResultCode: null,
      kraResultMsg: null,
      creditNoteReason: null,
      fiscalizedAt: null,
      createdAt: s.createdAt,
    }));

  const transmissionFeed = [
    ...persistedEtims.map((e) => ({ ...e, etimsId: e.id })),
    ...pendingSaleFeed,
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // 6. Compute Input Tax Deductions strictly from Supplier Invoices + ETR-tracked Pharmacy Expenses
  let vendorBills: any[] = [];
  try {
    const invRes = await db.execute(sql`
      SELECT
        si.id,
        si.invoice_number AS "invoiceNumber",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), '')
        ) AS "supplierName",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'tax_pin'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'kra_pin'), '')
        ) AS "supplierPin",
        COALESCE((to_jsonb(si)->>'invoice_total')::numeric, 0) AS "invoiceTotal",
        COALESCE(
          (to_jsonb(si)->>'vat_amount')::numeric,
          (to_jsonb(si)->>'tax_amount')::numeric,
          0
        ) AS "vatAmount",
        si.created_at AS "createdAt"
      FROM supplier_invoices si
      LEFT JOIN suppliers s ON si.supplier_id = s.id AND s.tenant_id = ${tenantId}
      WHERE si.tenant_id = ${tenantId}
        AND si.created_at >= ${startDate}::date
        AND si.created_at < ${endDate}::date
      ORDER BY si.created_at DESC;
    `);
    vendorBills = (((invRes as any).rows || invRes || []) as any[]).map((b) => ({
      source: 'SUPPLIER_INVOICE',
      refNumber: b.invoiceNumber,
      supplierName: b.supplierName || null,
      supplierPin: b.supplierPin || null,
      totalAmount: Number(b.invoiceTotal || 0),
      vatAmount: Number(b.vatAmount || 0),
      createdAt: b.createdAt,
    }));
  } catch (invErr: any) {
    console.warn('eTIMS supplier invoice input VAT warning:', invErr.message);
  }

  let expenseTaxBills: any[] = [];
  try {
    const expRes = await db.execute(sql`
      SELECT
        pe.id,
        pe.branch_id AS "branchId",
        pe.voucher_number AS "voucherNumber",
        pe.payee_name AS "payeeName",
        pe.kra_etr_number AS "kraEtrNumber",
        pe.subtotal,
        pe.vat_amount AS "vatAmount",
        pe.total_payable AS "totalPayable",
        pe.expense_date AS "expenseDate"
      FROM pharmacy_expenses pe
      WHERE pe.tenant_id = ${tenantId}
        AND pe.status IN ('APPROVED', 'DISBURSED')
        AND pe.expense_date >= ${startDate}::date
        AND pe.expense_date < ${endDate}::date
      ORDER BY pe.expense_date DESC;
    `);
    expenseTaxBills = (((expRes as any).rows || expRes || []) as any[])
      .filter((e) => (!branchFilterId ? true : Number(e.branchId || 0) === branchFilterId))
      .map((e) => ({
        source: 'EXPENSE_VOUCHER',
        refNumber: e.kraEtrNumber || e.voucherNumber,
        supplierName: e.payeeName || null,
        supplierPin: null,
        totalAmount: Number(e.totalPayable || 0),
        vatAmount: Number(e.vatAmount || 0),
        createdAt: e.expenseDate,
      }));
  } catch {
    // pharmacy_expenses may not exist yet
  }

  const allInputBills = [...vendorBills, ...expenseTaxBills];

  // 7. Aggregate Statutory Return Totals strictly from persisted records
  const grossSalesBilled = periodSales.reduce((sum, s) => sum + s.totalAmount, 0);
  const grossOutputVat = periodSales.reduce((sum, s) => sum + s.vatAmount, 0);
  const taxableSalesBase = periodSales.reduce((sum, s) => sum + s.taxableBase, 0);
  const exemptSalesBase = periodSales.reduce((sum, s) => sum + s.exemptBase, 0);

  // Subtract fiscalized eTIMS Credit Notes issued during the period
  const creditNotes = persistedEtims.filter(
    (e) => e.documentType === 'CREDIT_NOTE' && e.transmissionStatus === 'TRANSMITTED'
  );
  const creditNoteTotal = creditNotes.reduce((sum, cn) => sum + cn.totalAmount, 0);
  const creditNoteVat = creditNotes.reduce((sum, cn) => sum + cn.vatAmount, 0);

  const netOutputVat = Math.max(0, Number((grossOutputVat - creditNoteVat).toFixed(2)));
  const totalPurchasesBilled = allInputBills.reduce((sum, b) => sum + b.totalAmount, 0);
  const deductibleInputVat = allInputBills.reduce((sum, b) => sum + b.vatAmount, 0);
  const inputTaxBillCount = allInputBills.filter((b) => b.vatAmount > 0).length;
  const netPayableVat = Number((netOutputVat - deductibleInputVat).toFixed(2));

  const effectivePin = deviceRow?.kra_pin || tenantProfile.kraPin || null;
  const effectiveBusinessName = deviceRow?.business_name || tenantProfile.businessName || null;

  const missingDeviceFields: string[] = [];
  if (!effectivePin) missingDeviceFields.push('KRA PIN');
  if (!deviceRow?.bhf_id) missingDeviceFields.push('Branch ID (bhfId)');
  if (!deviceRow?.api_base_url) missingDeviceFields.push('OSCU/VSCU Endpoint URL');
  if (!deviceRow?.cmc_key) missingDeviceFields.push('CMC Communication Key');

  return {
    period: {
      periodType: bounds.periodType,
      year: bounds.year,
      month: bounds.month,
      quarter: bounds.quarter,
      label: bounds.periodLabel,
      startDate,
      endDate,
      dueDate: bounds.dueDate,
      branchId: branchFilterId,
    },
    business: {
      kraPin: effectivePin,
      businessName: effectiveBusinessName,
    },
    branches,
    deviceSettings: {
      kraPin: effectivePin || '',
      businessName: effectiveBusinessName || '',
      oscuVscuMode: deviceRow?.oscu_vscu_mode || 'OSCU',
      bhfId: deviceRow?.bhf_id || '',
      deviceSerialNumber: deviceRow?.device_serial_number || '',
      apiBaseUrl: deviceRow?.api_base_url || '',
      hasCmcKey: Boolean(deviceRow?.cmc_key),
      maskedCmcKey: maskSecret(deviceRow?.cmc_key || null),
      isConfigured: missingDeviceFields.length === 0,
      missingFields: missingDeviceFields,
      updatedAt: deviceRow?.updated_at || null,
    },
    taxCodes,
    summary: {
      grossSalesBilled,
      settledSalesCount: periodSales.length,
      taxableSalesBase,
      exemptSalesBase,
      creditNoteTotal,
      creditNoteVat,
      outputVat: netOutputVat,
      totalPurchasesBilled,
      deductibleInputVat,
      inputTaxBillCount,
      totalInputDocumentCount: allInputBills.length,
      netPayableVat,
      transmittedCount: transmissionFeed.filter((f) => f.transmissionStatus === 'TRANSMITTED').length,
      pendingTransmissionCount: transmissionFeed.filter((f) => f.transmissionStatus === 'PENDING').length,
      failedTransmissionCount: transmissionFeed.filter((f) => f.transmissionStatus === 'FAILED').length,
    },
    transmissionFeed,
    inputBills: allInputBills,
    periodSales,
  };
}

export async function getEtimsDashboard(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureEtimsTables();
    const bounds = resolvePeriodBounds(req);
    const data = await computeEtimsPeriodData(tenantId, bounds);

    return res.status(200).json({
      period: data.period,
      business: data.business,
      branches: data.branches,
      deviceSettings: data.deviceSettings,
      taxCodes: data.taxCodes,
      summary: data.summary,
      transmissionFeed: data.transmissionFeed,
    });
  } catch (error: any) {
    console.error('ETIMS DASHBOARD FETCH ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to load KRA eTIMS statutory ledger.' });
  }
}

export async function saveEtimsDeviceSettings(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureEtimsTables();

    const {
      kraPin,
      businessName,
      oscuVscuMode,
      bhfId,
      deviceSerialNumber,
      apiBaseUrl,
      cmcKey,
    } = req.body;

    const cleanPin = String(kraPin || '').trim().toUpperCase().slice(0, 32);
    const cleanMode = ['OSCU', 'VSCU'].includes(String(oscuVscuMode || '').toUpperCase())
      ? String(oscuVscuMode).toUpperCase()
      : 'OSCU';

    if (cleanPin && !/^[AP]\d{9}[A-Z]$/.test(cleanPin)) {
      return res.status(400).json({
        error: 'Invalid Kenyan KRA PIN format (expected 11 characters such as P051234567A).',
      });
    }

    // Preserve existing cmc_key if user leaves the secret input blank on update
    const existingRes = await db.execute(sql`
      SELECT cmc_key FROM etims_device_settings WHERE tenant_id = ${tenantId} LIMIT 1;
    `);
    const existingKey = (((existingRes as any).rows || existingRes || []) as any[])[0]?.cmc_key || null;
    const finalCmcKey = cmcKey && String(cmcKey).trim() ? String(cmcKey).trim() : existingKey;

    await db.execute(sql`
      INSERT INTO etims_device_settings (
        tenant_id,
        kra_pin,
        business_name,
        oscu_vscu_mode,
        bhf_id,
        device_serial_number,
        api_base_url,
        cmc_key,
        updated_by,
        updated_at
      )
      VALUES (
        ${tenantId},
        ${cleanPin || null},
        ${businessName ? String(businessName).trim().slice(0, 255) : null},
        ${cleanMode},
        ${bhfId ? String(bhfId).trim().slice(0, 16) : null},
        ${deviceSerialNumber ? String(deviceSerialNumber).trim().slice(0, 120) : null},
        ${apiBaseUrl ? String(apiBaseUrl).trim() : null},
        ${finalCmcKey},
        ${userId},
        NOW()
      )
      ON CONFLICT (tenant_id)
      DO UPDATE SET
        kra_pin = EXCLUDED.kra_pin,
        business_name = EXCLUDED.business_name,
        oscu_vscu_mode = EXCLUDED.oscu_vscu_mode,
        bhf_id = EXCLUDED.bhf_id,
        device_serial_number = EXCLUDED.device_serial_number,
        api_base_url = EXCLUDED.api_base_url,
        cmc_key = EXCLUDED.cmc_key,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW();
    `);

    return res.status(200).json({
      success: true,
      message: 'KRA eTIMS OSCU/VSCU device settings saved for this pharmacy tenant.',
    });
  } catch (error: any) {
    console.error('ETIMS SETTINGS SAVE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to save KRA eTIMS settings.' });
  }
}

export async function createEtimsTaxCode(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureEtimsTables();

    const { code, label, ratePercent, appliesTo } = req.body;
    const cleanCode = String(code || '').trim().toUpperCase().slice(0, 16);
    const cleanLabel = String(label || '').trim().slice(0, 150);
    const numericRate = Number(ratePercent ?? 0);

    if (!cleanCode || !cleanLabel) {
      return res.status(400).json({ error: 'Tax code and classification label are required.' });
    }
    if (isNaN(numericRate) || numericRate < 0 || numericRate > 100) {
      return res.status(400).json({ error: 'Tax rate percentage must be between 0 and 100.' });
    }

    const resInsert = await db.execute(sql`
      INSERT INTO etims_tax_codes (
        tenant_id,
        tax_type_code,
        label,
        rate_percent,
        applies_to,
        is_active,
        created_by
      )
      VALUES (
        ${tenantId},
        ${cleanCode},
        ${cleanLabel},
        ${numericRate.toFixed(2)},
        ${appliesTo ? String(appliesTo).trim().slice(0, 150) : null},
        TRUE,
        ${userId}
      )
      ON CONFLICT (tenant_id, tax_type_code)
      DO UPDATE SET
        label = EXCLUDED.label,
        rate_percent = EXCLUDED.rate_percent,
        applies_to = EXCLUDED.applies_to,
        is_active = TRUE
      RETURNING id, tax_type_code AS "code", label, rate_percent AS "ratePercent", applies_to AS "appliesTo";
    `);

    const saved = (((resInsert as any).rows || resInsert || []) as any[])[0];
    return res.status(201).json({ success: true, taxCode: saved });
  } catch (error: any) {
    console.error('ETIMS TAX CODE CREATE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to save tax code.' });
  }
}

export async function archiveEtimsTaxCode(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureEtimsTables();

    const taxCodeId = Number(req.params.id);
    if (isNaN(taxCodeId) || taxCodeId <= 0) {
      return res.status(400).json({ error: 'Invalid tax code ID.' });
    }

    const archRes = await db.execute(sql`
      UPDATE etims_tax_codes
      SET is_active = FALSE
      WHERE id = ${taxCodeId} AND tenant_id = ${tenantId}
      RETURNING id;
    `);
    const row = (((archRes as any).rows || archRes || []) as any[])[0];
    if (!row) {
      return res.status(404).json({ error: 'Tax code not found for this pharmacy tenant.' });
    }

    return res.status(200).json({ success: true, archivedId: taxCodeId });
  } catch (error: any) {
    console.error('ETIMS TAX CODE ARCHIVE ERROR:', error);
    return res.status(500).json({ error: 'Failed to archive tax code.' });
  }
}

export async function transmitSaleToEtims(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureEtimsTables();

    const saleId = Number(req.params.saleId);
    if (isNaN(saleId) || saleId <= 0) {
      return res.status(400).json({ error: 'Invalid POS Sale ID.' });
    }

    // 1. Require real KRA eTIMS OSCU/VSCU tenant credentials (never simulate live fiscalization)
    const devRes = await db.execute(sql`
      SELECT * FROM etims_device_settings
      WHERE tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const device = (((devRes as any).rows || devRes || []) as any[])[0];
    if (!device || !device.kra_pin || !device.bhf_id || !device.api_base_url || !device.cmc_key) {
      return res.status(503).json({
        error:
          'KRA eTIMS OSCU/VSCU device credentials are not configured for this pharmacy tenant. Configure KRA PIN, Branch ID (bhfId), OSCU/VSCU Endpoint URL, and CMC Key in the "Tax Codes & KRA Device Settings" tab before transmitting live invoices.',
      });
    }

    // 2. Verify sale strictly belongs to this tenant
    const saleRes = await db.execute(sql`
      SELECT
        s.id,
        (to_jsonb(s)->>'branch_id') AS "branchId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), ''),
          'SALE-' || s.id::text
        ) AS "invoiceNumber",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '')
        ) AS "customerName",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_pin'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'customer_kra_pin'), '')
        ) AS "customerPin",
        COALESCE(
          (to_jsonb(s)->>'total_amount')::numeric,
          (to_jsonb(s)->>'grand_total')::numeric,
          (to_jsonb(s)->>'total')::numeric,
          0
        ) AS "totalAmount",
        COALESCE(
          (to_jsonb(s)->>'tax_amount')::numeric,
          (to_jsonb(s)->>'vat_amount')::numeric,
          (to_jsonb(s)->>'tax')::numeric,
          0
        ) AS "vatAmount",
        s.created_at AS "createdAt"
      FROM sales s
      WHERE s.id = ${saleId} AND s.tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const sale = (((saleRes as any).rows || saleRes || []) as any[])[0];
    if (!sale) {
      return res.status(404).json({ error: 'POS sale not found for this pharmacy tenant.' });
    }

    // 3. Immutability guard: never overwrite or re-transmit an already fiscalized invoice
    const existingRes = await db.execute(sql`
      SELECT * FROM etims_invoices
      WHERE tenant_id = ${tenantId}
        AND sale_id = ${saleId}
        AND document_type = 'SALE_INVOICE'
      LIMIT 1;
    `);
    const existing = (((existingRes as any).rows || existingRes || []) as any[])[0];
    if (existing && existing.transmission_status === 'TRANSMITTED') {
      return res.status(409).json({
        error: `Sale #${saleId} is already fiscalized under KRA CU Invoice ${existing.etims_cu_invoice_number}. Fiscalized invoices cannot be modified; issue an eTIMS Credit Note for corrections.`,
      });
    }

    const total = Number(sale.totalAmount || 0);
    const vat = Number(sale.vatAmount || 0);
    const taxableBase = vat > 0 ? Math.max(0, Number((total - vat).toFixed(2))) : 0;
    const exemptBase = vat > 0 ? 0 : total;

    // 4. Send real HTTP request to configured KRA eTIMS OSCU/VSCU endpoint
    const endpoint = `${String(device.api_base_url).replace(/\/+$/, '')}/trnsSales/saveSales`;
    const kraPayload = {
      tin: device.kra_pin,
      bhfId: device.bhf_id,
      trdInvcNo: sale.invoiceNumber,
      invcNo: sale.id,
      custTin: sale.customerPin || null,
      custNm: sale.customerName || null,
      salesTyCd: 'N',
      rcptTyCd: 'S',
      totTaxblAmt: taxableBase,
      totTaxAmt: vat,
      totAmt: total,
      cfmDt: new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14),
    };

    let kraResultCode = 'ERR';
    let kraResultMsg = 'Failed to reach KRA eTIMS endpoint';
    let kraResponseData: any = null;
    let succeeded = false;

    try {
      const kraRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cmcKey: device.cmc_key,
        },
        body: JSON.stringify(kraPayload),
      });
      kraResponseData = await kraRes.json().catch(() => ({}));
      kraResultCode = String(kraResponseData?.resultCd || kraRes.status);
      kraResultMsg = String(kraResponseData?.resultMsg || kraRes.statusText);
      succeeded = kraRes.ok && kraResultCode === '000';
    } catch (netErr: any) {
      kraResultMsg = netErr.message || 'Network error reaching KRA eTIMS device';
    }

    const cuInvoiceNo = succeeded
      ? String(kraResponseData?.data?.rcptNo || kraResponseData?.data?.curRcptNo || '') || null
      : null;
    const receiptSig = succeeded ? String(kraResponseData?.data?.rcptSign || '') || null : null;
    const nextStatus = succeeded ? 'TRANSMITTED' : 'FAILED';

    if (existing) {
      await db.execute(sql`
        UPDATE etims_invoices
        SET
          etims_cu_invoice_number = ${cuInvoiceNo},
          cu_serial_number = ${device.device_serial_number || null},
          receipt_signature = ${receiptSig},
          transmission_status = ${nextStatus},
          kra_result_code = ${kraResultCode},
          kra_result_msg = ${kraResultMsg},
          raw_response = ${JSON.stringify(kraResponseData || {})}::jsonb,
          fiscalized_at = ${succeeded ? sql`NOW()` : null},
          updated_at = NOW()
        WHERE id = ${existing.id} AND tenant_id = ${tenantId};
      `);
    } else {
      await db.execute(sql`
        INSERT INTO etims_invoices (
          tenant_id,
          branch_id,
          sale_id,
          document_type,
          internal_invoice_number,
          etims_cu_invoice_number,
          cu_serial_number,
          receipt_signature,
          customer_name,
          customer_pin,
          taxable_amount,
          exempt_amount,
          vat_amount,
          total_amount,
          transmission_status,
          kra_result_code,
          kra_result_msg,
          raw_response,
          fiscalized_at,
          created_by
        )
        VALUES (
          ${tenantId},
          ${sale.branchId ? Number(sale.branchId) : branchId},
          ${sale.id},
          'SALE_INVOICE',
          ${sale.invoiceNumber},
          ${cuInvoiceNo},
          ${device.device_serial_number || null},
          ${receiptSig},
          ${sale.customerName || null},
          ${sale.customerPin || null},
          ${taxableBase.toFixed(2)},
          ${exemptBase.toFixed(2)},
          ${vat.toFixed(2)},
          ${total.toFixed(2)},
          ${nextStatus},
          ${kraResultCode},
          ${kraResultMsg},
          ${JSON.stringify(kraResponseData || {})}::jsonb,
          ${succeeded ? sql`NOW()` : null},
          ${userId}
        );
      `);
    }

    if (!succeeded) {
      return res.status(502).json({
        error: `KRA eTIMS rejected transmission (${kraResultCode}): ${kraResultMsg}`,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Sale ${sale.invoiceNumber} fiscalized with KRA eTIMS (CU Ref: ${cuInvoiceNo || 'Confirmed'}).`,
    });
  } catch (error: any) {
    console.error('ETIMS TRANSMIT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to transmit invoice to KRA eTIMS.' });
  }
}

export async function issueEtimsCreditNote(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureEtimsTables();

    const originalId = Number(req.params.id);
    const { reason } = req.body;

    if (isNaN(originalId) || originalId <= 0) {
      return res.status(400).json({ error: 'Invalid fiscalized invoice ID.' });
    }
    if (!reason || String(reason).trim().length < 5) {
      return res.status(400).json({ error: 'Provide an audit reason (min 5 characters) for issuing an eTIMS Credit Note.' });
    }

    // 1. Verify KRA device credentials before issuing live credit note
    const devRes = await db.execute(sql`
      SELECT * FROM etims_device_settings WHERE tenant_id = ${tenantId} LIMIT 1;
    `);
    const device = (((devRes as any).rows || devRes || []) as any[])[0];
    if (!device || !device.kra_pin || !device.bhf_id || !device.api_base_url || !device.cmc_key) {
      return res.status(503).json({
        error: 'Configure KRA eTIMS OSCU/VSCU credentials before transmitting a fiscalized credit note.',
      });
    }

    // 2. Fetch original fiscalized invoice strictly scoped to this tenant
    const origRes = await db.execute(sql`
      SELECT * FROM etims_invoices
      WHERE id = ${originalId}
        AND tenant_id = ${tenantId}
        AND document_type = 'SALE_INVOICE'
        AND transmission_status = 'TRANSMITTED'
      LIMIT 1;
    `);
    const original = (((origRes as any).rows || origRes || []) as any[])[0];
    if (!original) {
      return res.status(404).json({
        error: 'Only transmitted fiscalized invoices belonging to your tenant can have an eTIMS Credit Note issued.',
      });
    }

    // Prevent duplicate credit notes against the same original invoice
    const dupCnRes = await db.execute(sql`
      SELECT id FROM etims_invoices
      WHERE tenant_id = ${tenantId}
        AND original_etims_invoice_id = ${original.id}
        AND document_type = 'CREDIT_NOTE'
        AND transmission_status = 'TRANSMITTED'
      LIMIT 1;
    `);
    if ((((dupCnRes as any).rows || dupCnRes || []) as any[]).length > 0) {
      return res.status(409).json({
        error: `A fiscalized Credit Note has already been issued against ${original.internal_invoice_number}.`,
      });
    }

    const cnNumber = `CN-${original.internal_invoice_number}`;
    const endpoint = `${String(device.api_base_url).replace(/\/+$/, '')}/trnsSales/saveSales`;
    const kraPayload = {
      tin: device.kra_pin,
      bhfId: device.bhf_id,
      trdInvcNo: cnNumber,
      orgInvcNo: original.sale_id || original.id,
      custTin: original.customer_pin || null,
      custNm: original.customer_name || null,
      salesTyCd: 'N',
      rcptTyCd: 'R',
      totTaxblAmt: Number(original.taxable_amount || 0),
      totTaxAmt: Number(original.vat_amount || 0),
      totAmt: Number(original.total_amount || 0),
      cfmDt: new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14),
    };

    let kraResultCode = 'ERR';
    let kraResultMsg = 'Failed to reach KRA eTIMS endpoint';
    let kraResponseData: any = null;
    let succeeded = false;

    try {
      const kraRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cmcKey: device.cmc_key,
        },
        body: JSON.stringify(kraPayload),
      });
      kraResponseData = await kraRes.json().catch(() => ({}));
      kraResultCode = String(kraResponseData?.resultCd || kraRes.status);
      kraResultMsg = String(kraResponseData?.resultMsg || kraRes.statusText);
      succeeded = kraRes.ok && kraResultCode === '000';
    } catch (netErr: any) {
      kraResultMsg = netErr.message || 'Network error reaching KRA eTIMS device';
    }

    const cuCreditNo = succeeded
      ? String(kraResponseData?.data?.rcptNo || kraResponseData?.data?.curRcptNo || '') || null
      : null;

    await db.execute(sql`
      INSERT INTO etims_invoices (
        tenant_id,
        branch_id,
        sale_id,
        original_etims_invoice_id,
        document_type,
        internal_invoice_number,
        etims_cu_invoice_number,
        cu_serial_number,
        receipt_signature,
        customer_name,
        customer_pin,
        taxable_amount,
        exempt_amount,
        vat_amount,
        total_amount,
        transmission_status,
        kra_result_code,
        kra_result_msg,
        credit_note_reason,
        raw_response,
        fiscalized_at,
        created_by
      )
      VALUES (
        ${tenantId},
        ${original.branch_id || branchId},
        ${original.sale_id || null},
        ${original.id},
        'CREDIT_NOTE',
        ${cnNumber},
        ${cuCreditNo},
        ${device.device_serial_number || null},
        ${succeeded ? String(kraResponseData?.data?.rcptSign || '') || null : null},
        ${original.customer_name || null},
        ${original.customer_pin || null},
        ${Number(original.taxable_amount || 0).toFixed(2)},
        ${Number(original.exempt_amount || 0).toFixed(2)},
        ${Number(original.vat_amount || 0).toFixed(2)},
        ${Number(original.total_amount || 0).toFixed(2)},
        ${succeeded ? 'TRANSMITTED' : 'FAILED'},
        ${kraResultCode},
        ${kraResultMsg},
        ${String(reason).trim()},
        ${JSON.stringify(kraResponseData || {})}::jsonb,
        ${succeeded ? sql`NOW()` : null},
        ${userId}
      );
    `);

    if (!succeeded) {
      return res.status(502).json({
        error: `KRA eTIMS rejected Credit Note (${kraResultCode}): ${kraResultMsg}`,
      });
    }

    return res.status(201).json({
      success: true,
      message: `Issued KRA eTIMS Credit Note ${cnNumber} linked to original invoice ${original.internal_invoice_number}.`,
    });
  } catch (error: any) {
    console.error('ETIMS CREDIT NOTE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to issue eTIMS Credit Note.' });
  }
}

function escapeCsvCell(value: any): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportItaxCsv(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureEtimsTables();
    const bounds = resolvePeriodBounds(req);
    const data = await computeEtimsPeriodData(tenantId, bounds);

    const lines: string[] = [
      'Schedule,Document Date,Document Ref,Counterparty,PIN,Taxable Base (KES),Exempt / Zero-Rated (KES),VAT Amount (KES),Total Amount (KES),eTIMS Status',
    ];

    for (const row of data.transmissionFeed) {
      const sign = row.documentType === 'CREDIT_NOTE' ? -1 : 1;
      lines.push(
        [
          row.documentType === 'CREDIT_NOTE' ? 'OUTPUT_CREDIT_NOTE' : 'OUTPUT_SALES',
          row.createdAt ? new Date(row.createdAt).toISOString().slice(0, 10) : '',
          row.etimsCuInvoiceNumber || row.internalInvoiceNumber,
          row.customerName || '',
          row.customerPin || '',
          (sign * Number(row.taxableAmount || 0)).toFixed(2),
          (sign * Number(row.exemptAmount || 0)).toFixed(2),
          (sign * Number(row.vatAmount || 0)).toFixed(2),
          (sign * Number(row.totalAmount || 0)).toFixed(2),
          row.transmissionStatus,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    for (const bill of data.inputBills) {
      const netBase = Math.max(0, Number((bill.totalAmount - bill.vatAmount).toFixed(2)));
      lines.push(
        [
          bill.source === 'EXPENSE_VOUCHER' ? 'INPUT_EXPENSE_ETR' : 'INPUT_SUPPLIER_INVOICE',
          bill.createdAt ? new Date(bill.createdAt).toISOString().slice(0, 10) : '',
          bill.refNumber || '',
          bill.supplierName || '',
          bill.supplierPin || '',
          (bill.vatAmount > 0 ? netBase : 0).toFixed(2),
          (bill.vatAmount > 0 ? 0 : bill.totalAmount).toFixed(2),
          Number(bill.vatAmount || 0).toFixed(2),
          Number(bill.totalAmount || 0).toFixed(2),
          'RECORDED',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const safePeriod = bounds.periodLabel.replace(/[^A-Za-z0-9_-]+/g, '-');
    return res.status(200).json({
      filename: `SmartCare-iTax-VAT3-${safePeriod}.csv`,
      csv: lines.join('\n'),
    });
  } catch (error: any) {
    console.error('ITAX CSV EXPORT ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to generate iTax VAT-3 CSV export.' });
  }
}