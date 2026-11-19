import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let copilotTablesReady = false;

async function ensureCopilotTables() {
  if (copilotTablesReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ai_copilot_sessions (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      user_id INTEGER,
      domain_key VARCHAR(40) NOT NULL,
      title VARCHAR(200) NOT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_ai_copilot_sessions_tenant
    ON ai_copilot_sessions (tenant_id, updated_at DESC);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ai_copilot_messages (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      session_id INTEGER NOT NULL REFERENCES ai_copilot_sessions(id) ON DELETE CASCADE,
      role VARCHAR(20) NOT NULL,
      content TEXT NOT NULL,
      evidence JSONB,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_ai_copilot_messages_session
    ON ai_copilot_messages (session_id, created_at ASC);
  `);

  copilotTablesReady = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? user?.tenant_id ?? 0);
  const rawBranch = Number(user?.branchId ?? user?.branch_id ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? 0);
  const tokenName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : '') ||
    user?.email ||
    '';

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    branchId: !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null,
    userId: !isNaN(rawUser) && rawUser > 0 ? rawUser : null,
    tokenName: String(tokenName).trim(),
  };
}

async function resolveOperatorName(
  tenantId: number,
  userId: number | null,
  tokenName: string
): Promise<string> {
  if (tokenName) return tokenName;
  if (!userId) return 'Authorized Staff';

  try {
    const uRes = await db.execute(sql`
      SELECT COALESCE(
        NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
        NULLIF(TRIM(to_jsonb(u)->>'name'), ''),
        NULLIF(TRIM(CONCAT(COALESCE(to_jsonb(u)->>'first_name', ''), ' ', COALESCE(to_jsonb(u)->>'last_name', ''))), ''),
        NULLIF(TRIM(to_jsonb(u)->>'email'), '')
      ) AS "displayName"
      FROM users u
      WHERE u.id = ${userId} AND u.tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const row = (((uRes as any).rows || uRes || []) as any[])[0];
    if (row?.displayName) return String(row.displayName);
  } catch {
    // Fall back cleanly
  }
  return `Staff #${userId}`;
}

interface CopilotDomainSpec {
  key: 'CROSS_OPERATIONAL' | 'EXPIRY_BATCH_RISK' | 'PATIENT_ADHERENCE' | 'TREASURY_MARGINS';
  label: string;
  shortTag: string;
  description: string;
  starterPrompts: string[];
}

const COPILOT_DOMAINS: CopilotDomainSpec[] = [
  {
    key: 'CROSS_OPERATIONAL',
    label: 'Cross-Operational Strategy',
    shortTag: 'CROSS-OPERATIONAL STRATEGY',
    description: 'Pharmacy dispensing throughput, stock depletion alerts, branch sales, and operational health.',
    starterPrompts: [
      'Summarize pharmacy operations telemetry',
      'Which medicines are depleted or below reorder level?',
      'Compare sales performance across pharmacy branches',
    ],
  },
  {
    key: 'EXPIRY_BATCH_RISK',
    label: 'FEFO Expiry & Batch Risk',
    shortTag: 'EXPIRY & BATCH RISK',
    description: 'Expired batches, 90-day expiry exposure, quarantined lots, and write-off loss telemetry.',
    starterPrompts: [
      'Audit batches expiring soon or already expired',
      'Calculate stock value at risk from near-expiry lots',
      'Review recent expiry and damage write-offs',
    ],
  },
  {
    key: 'PATIENT_ADHERENCE',
    label: 'Patient Refill & Adherence AI',
    shortTag: 'PATIENT REFILL & ADHERENCE',
    description: 'Repeat patient dispensing velocity, chronic refill follow-ups, and active prescription queues.',
    starterPrompts: [
      'Analyze repeat patients and refill follow-up opportunities',
      'Check pending or active prescriptions awaiting dispensing',
      'Highlight top dispensed medicines by unit volume',
    ],
  },
  {
    key: 'TREASURY_MARGINS',
    label: 'Treasury & Margin Analytics',
    shortTag: 'TREASURY & MARGINS',
    description: 'Gross revenue vs. verified COGS margins, unreconciled settlements, M-Pesa inflows, and payables.',
    starterPrompts: [
      'Analyze gross margin vs COGS across sold medicines',
      'Check unreconciled treasury settlements and M-Pesa flows',
      'Summarize open supplier invoices and approved expenses',
    ],
  },
];

function formatKES(val: number): string {
  return `KES ${Number(val || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function gatherTenantPharmacyTelemetry(tenantId: number) {
  // 1. Sales & Dispensing Volume (last 30 days + all-time)
  let sales30dRevenue = 0;
  let sales30dCount = 0;
  let unitsDispensed30d = 0;
  try {
    const sRes = await db.execute(sql`
      SELECT
        COUNT(*)::int AS "txCount",
        COALESCE(SUM(
          COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
        ), 0) AS "revenue"
      FROM sales s
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= (NOW() - INTERVAL '30 days')
        AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft');
    `);
    const sRow = (((sRes as any).rows || sRes || []) as any[])[0] || {};
    sales30dCount = Number(sRow.txCount || 0);
    sales30dRevenue = Number(sRow.revenue || 0);
  } catch {
    // Optional
  }

  try {
    const uRes = await db.execute(sql`
      SELECT COALESCE(SUM(si.quantity), 0) AS "units"
      FROM sale_items si
      INNER JOIN sales s ON si.sale_id = s.id
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= (NOW() - INTERVAL '30 days')
        AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft');
    `);
    const uRow = (((uRes as any).rows || uRes || []) as any[])[0] || {};
    unitsDispensed30d = Number(uRow.units || 0);
  } catch {
    // Optional
  }

  // 2. Top Sold Medicines (30d) & COGS Margin Telemetry
  let topMedicines: any[] = [];
  let totalCostedRevenue = 0;
  let totalCogs = 0;
  let missingCostCount = 0;
  try {
    const mRes = await db.execute(sql`
      SELECT
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
          'Medicine #' || si.medicine_id::text
        ) AS "medicineName",
        COALESCE(SUM(si.quantity), 0) AS "unitsSold",
        COALESCE(SUM(si.subtotal), 0) AS "revenue",
        COALESCE(SUM(
          si.quantity * COALESCE(
            NULLIF(mp.unit_purchase_cost, 0),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            0
          )
        ), 0) AS "cogs"
      FROM sale_items si
      INNER JOIN sales s ON si.sale_id = s.id
      LEFT JOIN medicines m ON si.medicine_id = m.id AND m.tenant_id = ${tenantId}
      LEFT JOIN medicine_prices mp ON mp.medicine_id = si.medicine_id AND mp.branch_id = s.branch_id
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= (NOW() - INTERVAL '30 days')
        AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
      GROUP BY si.medicine_id, to_jsonb(m)->>'medicine_name', to_jsonb(m)->>'name'
      ORDER BY "revenue" DESC
      LIMIT 10;
    `);
    topMedicines = (((mRes as any).rows || mRes || []) as any[]).map((r: any) => {
      const rev = Number(r.revenue || 0);
      const cogs = Number(r.cogs || 0);
      if (cogs > 0) {
        totalCostedRevenue += rev;
        totalCogs += cogs;
      } else {
        missingCostCount += 1;
      }
      return {
        medicineName: String(r.medicineName),
        unitsSold: Number(r.unitsSold || 0),
        revenue: rev,
        cogs,
      };
    });
  } catch {
    topMedicines = [];
  }

  // 3. Batch Expiry & Stock Health
  let expiredBatches: any[] = [];
  let expiringSoonBatches: any[] = [];
  let totalStockValuation = 0;
  try {
    const bRes = await db.execute(sql`
      SELECT
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
          'Medicine #' || mb.medicine_id::text
        ) AS "medicineName",
        COALESCE(NULLIF(TRIM(mb.batch_number), ''), 'BATCH-' || mb.id::text) AS "batchNumber",
        COALESCE(mb.current_quantity, 0) AS "qty",
        mb.expiry_date AS "expiryDate",
        COALESCE(
          NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
          0
        ) AS "unitCost"
      FROM medicine_batches mb
      INNER JOIN medicines m ON mb.medicine_id = m.id AND m.tenant_id = ${tenantId}
      WHERE mb.tenant_id = ${tenantId}
        AND COALESCE(mb.current_quantity, 0) > 0
      ORDER BY mb.expiry_date ASC NULLS LAST
      LIMIT 100;
    `);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const row of (((bRes as any).rows || bRes || []) as any[])) {
      const qty = Number(row.qty || 0);
      const cost = Number(row.unitCost || 0);
      const val = qty * cost;
      totalStockValuation += val;

      if (row.expiryDate) {
        const expStr = String(row.expiryDate).slice(0, 10);
        const expDt = new Date(`${expStr}T00:00:00`);
        const daysLeft = Math.ceil((expDt.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
        const item = {
          medicineName: String(row.medicineName),
          batchNumber: String(row.batchNumber),
          qty,
          expiryDate: expStr,
          daysLeft,
          value: val,
        };
        if (daysLeft <= 0) expiredBatches.push(item);
        else if (daysLeft <= 90) expiringSoonBatches.push(item);
      }
    }
  } catch {
    // Optional
  }

  // 4. Low / Depleted Stock Medicines
  let lowStockMeds: any[] = [];
  try {
    const lowRes = await db.execute(sql`
      SELECT
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
          'Medicine #' || m.id::text
        ) AS "medicineName",
        COALESCE((
          SELECT SUM(mb.current_quantity)
          FROM medicine_batches mb
          WHERE mb.medicine_id = m.id AND mb.tenant_id = ${tenantId}
        ), 0) AS "stockQty",
        COALESCE(
          (to_jsonb(m)->>'reorder_level')::numeric,
          (to_jsonb(m)->>'min_stock_level')::numeric,
          0
        ) AS "reorderLevel"
      FROM medicines m
      WHERE m.tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(m)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
      LIMIT 150;
    `);

    for (const r of (((lowRes as any).rows || lowRes || []) as any[])) {
      const stk = Number(r.stockQty || 0);
      const minLvl = Number(r.reorderLevel || 0);
      if (stk <= 0 || (minLvl > 0 && stk <= minLvl)) {
        lowStockMeds.push({
          medicineName: String(r.medicineName),
          stockQty: stk,
          reorderLevel: minLvl,
        });
      }
    }
  } catch {
    // Optional
  }

  // 5. Patient & Prescription Telemetry
  let patientCount = 0;
  let repeatPatients: any[] = [];
  let pendingPrescriptionsCount = 0;
  try {
    const pRes = await db.execute(sql`
      SELECT COUNT(*)::int AS "cnt" FROM patients WHERE tenant_id = ${tenantId};
    `);
    patientCount = Number((((pRes as any).rows || pRes || []) as any[])[0]?.cnt || 0);
  } catch {
    // Optional
  }

  try {
    const repRes = await db.execute(sql`
      SELECT
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'patient_name'), ''),
          'Walk-in / Named Patient'
        ) AS "patientLabel",
        COUNT(*)::int AS "visits",
        COALESCE(SUM(
          COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, 0)
        ), 0) AS "spend"
      FROM sales s
      WHERE s.tenant_id = ${tenantId}
        AND (
          NULLIF(TRIM(to_jsonb(s)->>'customer_name'), '') IS NOT NULL
          OR NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '') IS NOT NULL
          OR NULLIF(TRIM(to_jsonb(s)->>'patient_id'), '') IS NOT NULL
        )
        AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
      GROUP BY 1
      HAVING COUNT(*) >= 2
      ORDER BY "visits" DESC, "spend" DESC
      LIMIT 8;
    `);
    repeatPatients = (((repRes as any).rows || repRes || []) as any[]).map((r: any) => ({
      patientLabel: String(r.patientLabel),
      visits: Number(r.visits || 0),
      spend: Number(r.spend || 0),
    }));
  } catch {
    repeatPatients = [];
  }

  try {
    const rxRes = await db.execute(sql`
      SELECT COUNT(*)::int AS "cnt"
      FROM prescriptions
      WHERE tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(prescriptions)->>'status', '')) IN ('pending', 'awaiting_verification', 'verified', 'partially_dispensed');
    `);
    pendingPrescriptionsCount = Number((((rxRes as any).rows || rxRes || []) as any[])[0]?.cnt || 0);
  } catch {
    pendingPrescriptionsCount = 0;
  }

  // 6. Treasury, Unreconciled Settlements & Open Supplier Payables
  let unreconciledSettlementsCount = 0;
  let unreconciledSettlementsAmount = 0;
  try {
    const tsRes = await db.execute(sql`
      SELECT
        COUNT(*)::int AS "cnt",
        COALESCE(SUM(amount), 0) AS "amt"
      FROM treasury_settlements
      WHERE tenant_id = ${tenantId}
        AND clearing_status != 'RECONCILED';
    `);
    const tsRow = (((tsRes as any).rows || tsRes || []) as any[])[0] || {};
    unreconciledSettlementsCount = Number(tsRow.cnt || 0);
    unreconciledSettlementsAmount = Number(tsRow.amt || 0);
  } catch {
    // Optional
  }

  let openInvoicesCount = 0;
  let openInvoicesTotal = 0;
  try {
    const invRes = await db.execute(sql`
      SELECT
        COUNT(*)::int AS "cnt",
        COALESCE(SUM(COALESCE((to_jsonb(si)->>'invoice_total')::numeric, 0)), 0) AS "total"
      FROM supplier_invoices si
      WHERE si.tenant_id = ${tenantId}
        AND UPPER(COALESCE(si.payment_status, 'UNPAID')) != 'PAID';
    `);
    const invRow = (((invRes as any).rows || invRes || []) as any[])[0] || {};
    openInvoicesCount = Number(invRow.cnt || 0);
    openInvoicesTotal = Number(invRow.total || 0);
  } catch {
    // Optional
  }

  return {
    sales30dRevenue,
    sales30dCount,
    unitsDispensed30d,
    topMedicines,
    totalCostedRevenue,
    totalCogs,
    missingCostCount,
    expiredBatches,
    expiringSoonBatches,
    totalStockValuation,
    lowStockMeds,
    patientCount,
    repeatPatients,
    pendingPrescriptionsCount,
    unreconciledSettlementsCount,
    unreconciledSettlementsAmount,
    openInvoicesCount,
    openInvoicesTotal,
  };
}

function buildGroundedAdvisoryReply(
  domainKey: CopilotDomainSpec['key'],
  prompt: string,
  t: Awaited<ReturnType<typeof gatherTenantPharmacyTelemetry>>
) {
  const grossMarginAmount = t.totalCostedRevenue - t.totalCogs;
  const grossMarginPct =
    t.totalCostedRevenue > 0
      ? ((grossMarginAmount / t.totalCostedRevenue) * 100).toFixed(1)
      : null;

  const evidence = [
    { label: '30d Dispensing Sales', value: `${t.sales30dCount} sales (${formatKES(t.sales30dRevenue)})` },
    { label: 'Active Batch Valuation', value: formatKES(t.totalStockValuation) },
    {
      label: 'Expiry / Low Stock Alerts',
      value: `${t.expiredBatches.length} expired, ${t.expiringSoonBatches.length} ≤90d, ${t.lowStockMeds.length} low/out`,
    },
    {
      label: 'Unreconciled Treasury',
      value: `${t.unreconciledSettlementsCount} items (${formatKES(t.unreconciledSettlementsAmount)})`,
    },
  ];

  const lines: string[] = [];

  if (domainKey === 'EXPIRY_BATCH_RISK') {
    lines.push(`Pharmacy FEFO Expiry & Batch Risk Briefing (based on live tenant records for "${prompt}"):`);
    lines.push(
      `• Expired Batches on Hand: ${t.expiredBatches.length} | Expiring Within 90 Days: ${t.expiringSoonBatches.length} | Active Inventory Book Value: ${formatKES(t.totalStockValuation)}.`
    );
    if (t.expiredBatches.length > 0) {
      const sampleExp = t.expiredBatches
        .slice(0, 5)
        .map((b) => `${b.medicineName} [Lot ${b.batchNumber}, Qty ${b.qty}, Exp ${b.expiryDate}]`)
        .join('; ');
      lines.push(`• Immediate Quarantine / Write-Off Candidates: ${sampleExp}.`);
    }
    if (t.expiringSoonBatches.length > 0) {
      const sampleSoon = t.expiringSoonBatches
        .slice(0, 5)
        .map((b) => `${b.medicineName} [Lot ${b.batchNumber}, ${b.daysLeft}d left, Qty ${b.qty}]`)
        .join('; ');
      lines.push(`• Near-Expiry Lots to Prioritize Under FEFO: ${sampleSoon}.`);
    }
    if (t.expiredBatches.length === 0 && t.expiringSoonBatches.length === 0) {
      lines.push('• No expired or 90-day expiring batches are currently flagged in your active stock records.');
    }
    lines.push('• Recommended Action: Quarantine or write off expired batches in Inventory Valuation & Expiry so blocked stock cannot be dispensed at the counter.');
  } else if (domainKey === 'PATIENT_ADHERENCE') {
    lines.push(`Patient Refill & Adherence Advisory (based on live tenant records for "${prompt}"):`);
    lines.push(
      `• Registered Patients: ${t.patientCount} | Open / Active Prescriptions: ${t.pendingPrescriptionsCount} | 30-Day Dispensed Units: ${t.unitsDispensed30d.toLocaleString()}.`
    );
    if (t.repeatPatients.length > 0) {
      const topRep = t.repeatPatients
        .slice(0, 5)
        .map((p) => `${p.patientLabel} (${p.visits} visits, ${formatKES(p.spend)})`)
        .join('; ');
      lines.push(`• Repeat / Returning Patients Identified: ${topRep}.`);
    } else {
      lines.push('• No multi-visit named patient records have accumulated repeat visits yet in the current sales history.');
    }
    if (t.topMedicines.length > 0) {
      const topMedStr = t.topMedicines
        .slice(0, 4)
        .map((m) => `${m.medicineName} (${m.unitsSold} units)`)
        .join(', ');
      lines.push(`• Highest-Velocity Medicines (30d): ${topMedStr}.`);
    }
    lines.push('• Recommended Action: Follow up with repeat chronic/refill patients before their dispensed pack duration elapses and verify active prescriptions before dispensing.');
  } else if (domainKey === 'TREASURY_MARGINS') {
    lines.push(`Treasury & Margin Advisory (based on live tenant records for "${prompt}"):`);
    lines.push(
      `• 30-Day Gross Sales: ${formatKES(t.sales30dRevenue)} across ${t.sales30dCount} transactions.`
    );
    if (t.totalCostedRevenue > 0) {
      lines.push(
        `• Verified Costed Sales COGS: ${formatKES(t.totalCogs)} against ${formatKES(t.totalCostedRevenue)} costed revenue → Gross Profit ${formatKES(grossMarginAmount)} (${grossMarginPct}%).`
      );
    } else {
      lines.push('• Verified COGS is currently KES 0.00—record unit purchase costs on medicines or goods received notes to compute exact gross margin.');
    }
    if (t.missingCostCount > 0) {
      lines.push(`• Cost Data Gap: ${t.missingCostCount} sold medicine line(s) lack a unit purchase cost.`);
    }
    lines.push(
      `• Unreconciled Treasury Settlements: ${t.unreconciledSettlementsCount} items totaling ${formatKES(t.unreconciledSettlementsAmount)} | Open Supplier Invoices: ${t.openInvoicesCount} (${formatKES(t.openInvoicesTotal)}).`
    );
    lines.push('• Recommended Action: Reconcile pending treasury items in the Bank Reconciliation Workbench and clear verified supplier payables.');
  } else {
    lines.push(`Cross-Operational Pharmacy Telemetry Briefing (based on live tenant records for "${prompt}"):`);
    lines.push(
      `• Last 30 Days: ${t.sales30dCount} sales generating ${formatKES(t.sales30dRevenue)} across ${t.unitsDispensed30d.toLocaleString()} dispensed units.`
    );
    lines.push(
      `• Inventory & Stock Health: ${formatKES(t.totalStockValuation)} active batch book value, ${t.lowStockMeds.length} depleted/low-stock medicine(s), ${t.expiredBatches.length} expired batch(es), and ${t.expiringSoonBatches.length} expiring within 90 days.`
    );
    if (t.lowStockMeds.length > 0) {
      const lowNames = t.lowStockMeds
        .slice(0, 5)
        .map((m) => `${m.medicineName} (${m.stockQty} left vs min ${m.reorderLevel})`)
        .join('; ');
      lines.push(`• Replenishment Watchlist: ${lowNames}.`);
    }
    lines.push(
      `• Financial & Treasury Exposure: ${t.unreconciledSettlementsCount} unreconciled settlement(s) (${formatKES(t.unreconciledSettlementsAmount)}) and ${t.openInvoicesCount} unpaid supplier invoice(s) (${formatKES(t.openInvoicesTotal)}).`
    );
  }

  return {
    reply: lines.join('\n'),
    evidence,
  };
}

export async function getCopilotWorkspace(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureCopilotTables();

    const sessRes = await db.execute(sql`
      SELECT
        s.id,
        s.domain_key AS "domainKey",
        s.title,
        s.created_at AS "createdAt",
        s.updated_at AS "updatedAt",
        (SELECT COUNT(*)::int FROM ai_copilot_messages m WHERE m.session_id = s.id AND m.tenant_id = ${tenantId}) AS "messageCount"
      FROM ai_copilot_sessions s
      WHERE s.tenant_id = ${tenantId}
      ORDER BY s.updated_at DESC, s.id DESC
      LIMIT 50;
    `);

    const sessions = (((sessRes as any).rows || sessRes || []) as any[]).map((s: any) => ({
      id: Number(s.id),
      domainKey: String(s.domainKey),
      title: String(s.title),
      messageCount: Number(s.messageCount || 0),
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));

    let activeSession: any = null;
    let messages: any[] = [];

    const requestedSessionId = Number(req.query.sessionId);
    const targetSession =
      !isNaN(requestedSessionId) && requestedSessionId > 0
        ? sessions.find((s) => s.id === requestedSessionId)
        : null;

    if (targetSession) {
      activeSession = targetSession;
      const msgRes = await db.execute(sql`
        SELECT
          id,
          role,
          content,
          evidence,
          created_at AS "createdAt"
        FROM ai_copilot_messages
        WHERE session_id = ${targetSession.id} AND tenant_id = ${tenantId}
        ORDER BY id ASC;
      `);
      messages = (((msgRes as any).rows || msgRes || []) as any[]).map((m: any) => ({
        id: Number(m.id),
        role: String(m.role),
        content: String(m.content),
        evidence: Array.isArray(m.evidence) ? m.evidence : [],
        createdAt: m.createdAt,
      }));
    }

    return res.status(200).json({
      domains: COPILOT_DOMAINS,
      sessions,
      activeSession,
      messages,
    });
  } catch (error: any) {
    console.error('COPILOT WORKSPACE FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load SmartCare AI Copilot workspace.' });
  }
}

export async function createCopilotSession(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureCopilotTables();

    const rawDomain = String(req.body?.domainKey || 'CROSS_OPERATIONAL').toUpperCase();
    const domain =
      COPILOT_DOMAINS.find((d) => d.key === rawDomain) || COPILOT_DOMAINS[0];
    const title = String(req.body?.title || `${domain.label} Briefing`).trim().slice(0, 200);

    const insRes = await db.execute(sql`
      INSERT INTO ai_copilot_sessions (
        tenant_id,
        branch_id,
        user_id,
        domain_key,
        title
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${userId},
        ${domain.key},
        ${title}
      )
      RETURNING id, domain_key AS "domainKey", title, created_at AS "createdAt", updated_at AS "updatedAt";
    `);

    const created = (((insRes as any).rows || insRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      session: {
        id: Number(created.id),
        domainKey: String(created.domainKey),
        title: String(created.title),
        messageCount: 0,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      },
    });
  } catch (error: any) {
    console.error('CREATE COPILOT SESSION ERROR:', error);
    return res.status(500).json({ error: 'Failed to start new advisory session.' });
  }
}

export async function askCopilotAdvisor(req: Request, res: Response) {
  const startedAt = Date.now();
  try {
    const { tenantId, branchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureCopilotTables();

    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      return res.status(400).json({ error: 'Enter a pharmacy strategic or operational prompt.' });
    }

    const rawDomain = String(req.body?.domainKey || 'CROSS_OPERATIONAL').toUpperCase();
    const domain =
      COPILOT_DOMAINS.find((d) => d.key === rawDomain) || COPILOT_DOMAINS[0];

    let sessionId = Number(req.body?.sessionId);
    if (!isNaN(sessionId) && sessionId > 0) {
      const checkSess = await db.execute(sql`
        SELECT id FROM ai_copilot_sessions
        WHERE id = ${sessionId} AND tenant_id = ${tenantId}
        LIMIT 1;
      `);
      if ((((checkSess as any).rows || checkSess || []) as any[]).length === 0) {
        return res.status(404).json({ error: 'Advisory session not found for this pharmacy tenant.' });
      }
    } else {
      const sessionTitle = prompt.length > 68 ? `${prompt.slice(0, 65)}...` : prompt;
      const newSess = await db.execute(sql`
        INSERT INTO ai_copilot_sessions (
          tenant_id,
          branch_id,
          user_id,
          domain_key,
          title
        )
        VALUES (
          ${tenantId},
          ${branchId},
          ${userId},
          ${domain.key},
          ${sessionTitle}
        )
        RETURNING id;
      `);
      sessionId = Number((((newSess as any).rows || newSess || []) as any[])[0].id);
    }

    // Persist user prompt
    const userMsgRes = await db.execute(sql`
      INSERT INTO ai_copilot_messages (
        tenant_id,
        session_id,
        role,
        content,
        evidence
      )
      VALUES (
        ${tenantId},
        ${sessionId},
        'user',
        ${prompt},
        '[]'::jsonb
      )
      RETURNING id, role, content, evidence, created_at AS "createdAt";
    `);
    const userMessage = (((userMsgRes as any).rows || userMsgRes || []) as any[])[0];

    // Gather live tenant telemetry and generate grounded pharmacy briefing
    const telemetry = await gatherTenantPharmacyTelemetry(tenantId);
    const { reply, evidence } = buildGroundedAdvisoryReply(domain.key, prompt, telemetry);

    const aiMsgRes = await db.execute(sql`
      INSERT INTO ai_copilot_messages (
        tenant_id,
        session_id,
        role,
        content,
        evidence
      )
      VALUES (
        ${tenantId},
        ${sessionId},
        'assistant',
        ${reply},
        ${JSON.stringify(evidence)}::jsonb
      )
      RETURNING id, role, content, evidence, created_at AS "createdAt";
    `);
    const assistantMessage = (((aiMsgRes as any).rows || aiMsgRes || []) as any[])[0];

    await db.execute(sql`
      UPDATE ai_copilot_sessions
      SET domain_key = ${domain.key}, updated_at = NOW()
      WHERE id = ${sessionId} AND tenant_id = ${tenantId};
    `);

    // Bidirectional sync: record audited run in report_executions if present
    try {
      const durationMs = Math.max(1, Date.now() - startedAt);
      const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
      const execId = `AI-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const todayStr = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

      await db.execute(sql`
        INSERT INTO report_executions (
          tenant_id,
          execution_id,
          report_key,
          report_name,
          category,
          operator_user_id,
          operator_name,
          branch_id,
          start_date,
          end_date,
          export_format,
          row_count,
          exported_rows,
          duration_ms,
          status
        )
        VALUES (
          ${tenantId},
          ${execId},
          'ai-copilot-advisory',
          ${`Copilot (${domain.label}): ${prompt.slice(0, 140)}`},
          'AI Advisory',
          ${userId},
          ${operatorName},
          ${branchId},
          ${todayStr}::date,
          ${todayStr}::date,
          'JSON',
          ${evidence.length},
          0,
          ${durationMs},
          'COMPLETED'
        );
      `);
    } catch {
      // Non-blocking audit sync
    }

    return res.status(200).json({
      success: true,
      sessionId,
      userMessage: {
        id: Number(userMessage.id),
        role: 'user',
        content: String(userMessage.content),
        evidence: [],
        createdAt: userMessage.createdAt,
      },
      assistantMessage: {
        id: Number(assistantMessage.id),
        role: 'assistant',
        content: String(assistantMessage.content),
        evidence,
        createdAt: assistantMessage.createdAt,
      },
    });
  } catch (error: any) {
    console.error('COPILOT ASK ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to generate AI Copilot advisory.' });
  }
}

export async function deleteCopilotSession(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureCopilotTables();
    const sessionId = Number(req.params.id);
    if (isNaN(sessionId) || sessionId <= 0) {
      return res.status(400).json({ error: 'Invalid session ID.' });
    }

    const delRes = await db.execute(sql`
      DELETE FROM ai_copilot_sessions
      WHERE id = ${sessionId} AND tenant_id = ${tenantId}
      RETURNING id;
    `);
    if ((((delRes as any).rows || delRes || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Advisory session not found for this tenant.' });
    }

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('DELETE COPILOT SESSION ERROR:', error);
    return res.status(500).json({ error: 'Failed to delete advisory session.' });
  }
}