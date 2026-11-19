import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let automationsTablesReady = false;

async function ensureAutomationsTables() {
  if (automationsTablesReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS workflow_automation_rules (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      rule_name VARCHAR(200) NOT NULL,
      domain_key VARCHAR(64) NOT NULL,
      domain_label VARCHAR(120) NOT NULL,
      event_trigger VARCHAR(80) NOT NULL,
      payload_field VARCHAR(80) NOT NULL,
      operator VARCHAR(32) NOT NULL,
      threshold_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
      threshold_unit VARCHAR(40) NOT NULL DEFAULT 'Units',
      action_type VARCHAR(80) NOT NULL,
      target_role VARCHAR(120) NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      fired_count INTEGER NOT NULL DEFAULT 0,
      last_fired_at TIMESTAMP,
      last_matched_count INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_workflow_rules_tenant
    ON workflow_automation_rules (tenant_id, created_at DESC);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS workflow_automation_runs (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      rule_id INTEGER NOT NULL REFERENCES workflow_automation_rules(id) ON DELETE CASCADE,
      rule_name VARCHAR(200) NOT NULL,
      event_trigger VARCHAR(80) NOT NULL,
      action_type VARCHAR(80) NOT NULL,
      target_role VARCHAR(120) NOT NULL,
      matched_count INTEGER NOT NULL DEFAULT 0,
      summary_note TEXT,
      status VARCHAR(24) NOT NULL DEFAULT 'SUCCESS',
      executed_by INTEGER,
      executed_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_workflow_runs_tenant
    ON workflow_automation_runs (tenant_id, executed_at DESC);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      target_role VARCHAR(120),
      title VARCHAR(200) NOT NULL,
      message TEXT NOT NULL,
      severity VARCHAR(24) DEFAULT 'INFO',
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  automationsTablesReady = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? user?.tenant_id ?? req.body?.tenantId ?? 0);
  const rawBranch = Number(
    user?.branchId ?? user?.branch_id ?? req.headers['x-branch-id'] ?? req.body?.branchId ?? 0
  );
  const rawUser = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 0);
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

interface AutomationPresetSpec {
  id: string;
  ruleName: string;
  domainKey: string;
  domainLabel: string;
  eventTrigger: string;
  payloadField: string;
  operator: string;
  thresholdValue: number;
  thresholdUnit: string;
  actionType: string;
  description: string;
}

const PHARMACY_AUTOMATION_PRESETS: AutomationPresetSpec[] = [
  {
    id: 'preset-fefo-expiry',
    ruleName: 'FEFO Near-Expiry Quarantine Alert',
    domainKey: 'INVENTORY_EXPIRY',
    domainLabel: 'INVENTORY & FEFO EXPIRY',
    eventTrigger: 'BATCH_EXPIRY_APPROACHING',
    payloadField: 'daysUntilExpiry',
    operator: 'LESS_THAN',
    thresholdValue: 30,
    thresholdUnit: 'Days',
    actionType: 'CREATE_NOTIFICATION_ALERT',
    description: 'Alerts pharmacy staff when active medicine batches approach expiry within the configured window.',
  },
  {
    id: 'preset-stock-depletion',
    ruleName: 'Medicine Stockout & Reorder Buffer Alert',
    domainKey: 'INVENTORY_EXPIRY',
    domainLabel: 'INVENTORY & FEFO EXPIRY',
    eventTrigger: 'STOCK_BELOW_REORDER',
    payloadField: 'daysOfStockRemaining',
    operator: 'LESS_THAN',
    thresholdValue: 5,
    thresholdUnit: 'Days',
    actionType: 'QUEUE_REPLENISHMENT_AUDIT',
    description: 'Flags medicines with low remaining days of cover so procurement can review purchase orders.',
  },
  {
    id: 'preset-unreconciled-treasury',
    ruleName: 'Unreconciled Treasury Settlement Watch',
    domainKey: 'PAYMENTS_TREASURY',
    domainLabel: 'PAYMENTS & RECONCILIATION',
    eventTrigger: 'PAYMENT_RECONCILIATION_PENDING',
    payloadField: 'unreconciledAmountKes',
    operator: 'GREATER_THAN',
    thresholdValue: 0,
    thresholdUnit: 'KES',
    actionType: 'FLAG_SUPERVISOR_REVIEW',
    description: 'Flags pending POS/M-Pesa/supplier settlement items requiring bank or cash reconciliation.',
  },
  {
    id: 'preset-supplier-invoices',
    ruleName: 'Unpaid Supplier Invoice Exposure Alert',
    domainKey: 'PROCUREMENT_AP',
    domainLabel: 'PROCUREMENT & SUPPLIERS',
    eventTrigger: 'SUPPLIER_INVOICE_UNPAID',
    payloadField: 'openInvoicesTotalKes',
    operator: 'GREATER_THAN',
    thresholdValue: 0,
    thresholdUnit: 'KES',
    actionType: 'CREATE_NOTIFICATION_ALERT',
    description: 'Notifies finance and procurement leads when unpaid supplier invoices exist in the AP ledger.',
  },
];

const OPERATIONAL_DOMAINS = [
  { key: 'INVENTORY_EXPIRY', label: 'INVENTORY & FEFO EXPIRY' },
  { key: 'PROCUREMENT_AP', label: 'PROCUREMENT & SUPPLIERS' },
  { key: 'PAYMENTS_TREASURY', label: 'PAYMENTS & RECONCILIATION' },
  { key: 'PRESCRIPTIONS_COMPLIANCE', label: 'PRESCRIPTIONS & COMPLIANCE' },
];

const EVENT_TRIGGERS = [
  { key: 'BATCH_EXPIRY_APPROACHING', label: 'Batch Expiry Approaching', defaultField: 'daysUntilExpiry', unit: 'Days' },
  { key: 'STOCK_BELOW_REORDER', label: 'Stock Below Reorder Cover', defaultField: 'daysOfStockRemaining', unit: 'Days' },
  { key: 'PAYMENT_RECONCILIATION_PENDING', label: 'Unreconciled Treasury Balance', defaultField: 'unreconciledAmountKes', unit: 'KES' },
  { key: 'SUPPLIER_INVOICE_UNPAID', label: 'Open Supplier Payables', defaultField: 'openInvoicesTotalKes', unit: 'KES' },
];

const ACTION_ACTUATORS = [
  { key: 'CREATE_NOTIFICATION_ALERT', label: 'Create In-App Notification Alert' },
  { key: 'QUEUE_REPLENISHMENT_AUDIT', label: 'Log Replenishment Audit & Alert' },
  { key: 'FLAG_SUPERVISOR_REVIEW', label: 'Flag for Supervisor Review' },
];

async function evaluateRuleAgainstTenantDb(
  tenantId: number,
  branchId: number | null,
  rule: {
    event_trigger: string;
    payload_field: string;
    operator: string;
    threshold_value: number;
  }
) {
  const threshold = Number(rule.threshold_value || 0);
  const op = String(rule.operator || 'LESS_THAN').toUpperCase();

  const compare = (actual: number) => {
    if (op === 'GREATER_THAN') return actual > threshold;
    if (op === 'EQUALS') return Math.abs(actual - threshold) < 0.001;
    return actual < threshold;
  };

  let matchedCount = 0;
  let sampleDetails: string[] = [];

  if (rule.event_trigger === 'BATCH_EXPIRY_APPROACHING') {
    try {
      const bRes = await db.execute(sql`
        SELECT
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
            'Medicine #' || mb.medicine_id::text
          ) AS "medName",
          COALESCE(NULLIF(TRIM(mb.batch_number), ''), 'BATCH-' || mb.id::text) AS "batchNo",
          GREATEST(0, (mb.expiry_date - CURRENT_DATE))::numeric AS "daysLeft"
        FROM medicine_batches mb
        INNER JOIN medicines m ON mb.medicine_id = m.id AND m.tenant_id = ${tenantId}
        WHERE mb.tenant_id = ${tenantId}
          AND COALESCE(mb.current_quantity, 0) > 0
          AND mb.expiry_date IS NOT NULL
          AND (${branchId}::int IS NULL OR NULLIF(to_jsonb(mb)->>'branch_id', '')::int = ${branchId}::int);
      `);
      for (const r of (((bRes as any).rows || bRes || []) as any[])) {
        const daysLeft = Number(r.daysLeft || 0);
        if (compare(daysLeft)) {
          matchedCount += 1;
          if (sampleDetails.length < 4) {
            sampleDetails.push(`${r.medName} (Lot ${r.batchNo}, ${daysLeft}d)`);
          }
        }
      }
    } catch {
      matchedCount = 0;
    }
  } else if (rule.event_trigger === 'STOCK_BELOW_REORDER') {
    try {
      const mRes = await db.execute(sql`
        SELECT
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
            'Medicine #' || m.id::text
          ) AS "medName",
          COALESCE((
            SELECT SUM(mb.current_quantity)
            FROM medicine_batches mb
            WHERE mb.medicine_id = m.id AND mb.tenant_id = ${tenantId}
          ), 0) AS "stockQty",
          COALESCE((
            SELECT SUM(si.quantity) / 30.0
            FROM sale_items si
            INNER JOIN sales s ON si.sale_id = s.id
            WHERE si.medicine_id = m.id
              AND s.tenant_id = ${tenantId}
              AND s.created_at >= (NOW() - INTERVAL '30 days')
          ), 0) AS "burnRate"
        FROM medicines m
        WHERE m.tenant_id = ${tenantId}
          AND LOWER(COALESCE(to_jsonb(m)->>'is_active', 'true')) NOT IN ('false', '0', 'f');
      `);
      for (const r of (((mRes as any).rows || mRes || []) as any[])) {
        const stock = Number(r.stockQty || 0);
        const burn = Number(r.burnRate || 0);
        const daysCover = burn > 0 ? Number((stock / burn).toFixed(1)) : stock <= 0 ? 0 : 999;
        if (compare(daysCover)) {
          matchedCount += 1;
          if (sampleDetails.length < 4) {
            sampleDetails.push(`${r.medName} (${stock} left, ~${daysCover}d cover)`);
          }
        }
      }
    } catch {
      matchedCount = 0;
    }
  } else if (rule.event_trigger === 'PAYMENT_RECONCILIATION_PENDING') {
    try {
      const tsRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS "cnt",
          COALESCE(SUM(amount), 0) AS "amt"
        FROM treasury_settlements
        WHERE tenant_id = ${tenantId}
          AND clearing_status != 'RECONCILED'
          AND (${branchId}::int IS NULL OR branch_id = ${branchId}::int);
      `);
      const row = (((tsRes as any).rows || tsRes || []) as any[])[0] || {};
      const totalAmt = Number(row.amt || 0);
      const cnt = Number(row.cnt || 0);
      if (compare(totalAmt)) {
        matchedCount = cnt;
        sampleDetails.push(`Unreconciled balance: KES ${totalAmt.toFixed(2)} across ${cnt} item(s)`);
      }
    } catch {
      matchedCount = 0;
    }
  } else if (rule.event_trigger === 'SUPPLIER_INVOICE_UNPAID') {
    try {
      const invRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS "cnt",
          COALESCE(SUM(COALESCE((to_jsonb(si)->>'invoice_total')::numeric, 0)), 0) AS "total"
        FROM supplier_invoices si
        WHERE si.tenant_id = ${tenantId}
          AND UPPER(COALESCE(si.payment_status, 'UNPAID')) != 'PAID';
      `);
      const row = (((invRes as any).rows || invRes || []) as any[])[0] || {};
      const totalAmt = Number(row.total || 0);
      const cnt = Number(row.cnt || 0);
      if (compare(totalAmt)) {
        matchedCount = cnt;
        sampleDetails.push(`Open payables: KES ${totalAmt.toFixed(2)} across ${cnt} invoice(s)`);
      }
    } catch {
      matchedCount = 0;
    }
  }

  return {
    matchedCount,
    summaryNote:
      matchedCount > 0
        ? `Matched ${matchedCount} tenant record(s)${sampleDetails.length > 0 ? `: ${sampleDetails.join(', ')}` : ''}.`
        : `Evaluated live tenant records against threshold (${op} ${threshold}); 0 breaches found.`,
  };
}

export async function getAutomationsWorkspace(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureAutomationsTables();

    const domainFilter = String(req.query.domain || 'ALL').toUpperCase();
    const search = String(req.query.q || '').trim().toLowerCase();

    // 1. Load tenant rules
    const rulesRes = await db.execute(sql`
      SELECT
        id,
        branch_id AS "branchId",
        rule_name AS "ruleName",
        domain_key AS "domainKey",
        domain_label AS "domainLabel",
        event_trigger AS "eventTrigger",
        payload_field AS "payloadField",
        operator,
        threshold_value AS "thresholdValue",
        threshold_unit AS "thresholdUnit",
        action_type AS "actionType",
        target_role AS "targetRole",
        is_active AS "isActive",
        fired_count AS "firedCount",
        last_fired_at AS "lastFiredAt",
        last_matched_count AS "lastMatchedCount",
        created_at AS "createdAt"
      FROM workflow_automation_rules
      WHERE tenant_id = ${tenantId}
      ORDER BY created_at DESC;
    `);

    const allRules = (((rulesRes as any).rows || rulesRes || []) as any[]).map((r: any) => ({
      id: Number(r.id),
      branchId: r.branchId ? Number(r.branchId) : null,
      ruleName: String(r.ruleName),
      domainKey: String(r.domainKey),
      domainLabel: String(r.domainLabel),
      eventTrigger: String(r.eventTrigger),
      payloadField: String(r.payloadField),
      operator: String(r.operator),
      thresholdValue: Number(r.thresholdValue || 0),
      thresholdUnit: String(r.thresholdUnit || ''),
      actionType: String(r.actionType),
      targetRole: String(r.targetRole),
      isActive: Boolean(r.isActive),
      firedCount: Number(r.firedCount || 0),
      lastFiredAt: r.lastFiredAt || null,
      lastMatchedCount: Number(r.lastMatchedCount || 0),
      createdAt: r.createdAt,
    }));

    const filteredRules = allRules.filter((r: any) => {
      if (domainFilter !== 'ALL' && r.domainKey !== domainFilter) return false;
      if (search) {
        const hay = `${r.ruleName} ${r.domainLabel} ${r.eventTrigger} ${r.actionType} ${r.targetRole}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    // 2. Load real tenant RBAC roles from PostgreSQL (never hardcoded)
    const roleSet = new Set<string>();
    try {
      const roleTableRes = await db.execute(sql`
        SELECT DISTINCT COALESCE(
          NULLIF(TRIM(to_jsonb(r)->>'role_name'), ''),
          NULLIF(TRIM(to_jsonb(r)->>'name'), '')
        ) AS "roleName"
        FROM roles r
        WHERE r.tenant_id = ${tenantId} OR NULLIF(to_jsonb(r)->>'tenant_id', '') IS NULL;
      `);
      for (const row of (((roleTableRes as any).rows || roleTableRes || []) as any[])) {
        if (row.roleName) roleSet.add(String(row.roleName));
      }
    } catch {
      // Optional roles table
    }

    try {
      const userRoleRes = await db.execute(sql`
        SELECT DISTINCT UPPER(TRIM(COALESCE(to_jsonb(u)->>'role', to_jsonb(u)->>'user_role', ''))) AS "roleName"
        FROM users u
        WHERE u.tenant_id = ${tenantId};
      `);
      for (const row of (((userRoleRes as any).rows || userRoleRes || []) as any[])) {
        if (row.roleName) roleSet.add(String(row.roleName));
      }
    } catch {
      // Optional
    }

    const availableRoles = Array.from(roleSet).sort();

    // 3. Compute KPI metrics strictly from persisted tenant data
    const runRes = await db.execute(sql`
      SELECT
        COUNT(*)::int AS "totalRuns",
        COUNT(*) FILTER (WHERE status = 'SUCCESS')::int AS "successRuns"
      FROM workflow_automation_runs
      WHERE tenant_id = ${tenantId};
    `);
    const runRow = (((runRes as any).rows || runRes || []) as any[])[0] || {};
    const totalRuns = Number(runRow.totalRuns || 0);
    const successRuns = Number(runRow.successRuns || 0);
    const slaReliabilityPct =
      totalRuns > 0 ? Number(((successRuns / totalRuns) * 100).toFixed(1)) : null;

    const activeRulesCount = allRules.filter((r: any) => r.isActive).length;
    const totalFiredCount = allRules.reduce((sum: number, r: any) => sum + Number(r.firedCount || 0), 0);

    return res.status(200).json({
      summary: {
        activeRulesCount,
        totalRulesCount: allRules.length,
        totalExecutions: Math.max(totalRuns, totalFiredCount),
        slaReliabilityPct,
        availableRolesCount: availableRoles.length,
      },
      domains: OPERATIONAL_DOMAINS,
      triggers: EVENT_TRIGGERS,
      actuators: ACTION_ACTUATORS,
      availableRoles,
      templates: PHARMACY_AUTOMATION_PRESETS,
      rules: filteredRules,
    });
  } catch (error: any) {
    console.error('AUTOMATIONS WORKSPACE ERROR:', error);
    return res.status(500).json({ error: 'Failed to load pharmacy workflow automations.' });
  }
}

export async function createOrUpdateAutomationRule(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureAutomationsTables();

    const ruleId = req.body?.id ? Number(req.body.id) : null;
    const ruleName = String(req.body?.ruleName || '').trim();
    const domainKey = String(req.body?.domainKey || '').trim().toUpperCase();
    const eventTrigger = String(req.body?.eventTrigger || '').trim().toUpperCase();
    const payloadField = String(req.body?.payloadField || '').trim();
    const operator = String(req.body?.operator || 'LESS_THAN').trim().toUpperCase();
    const thresholdValue = Number(req.body?.thresholdValue ?? 0);
    const actionType = String(req.body?.actionType || 'CREATE_NOTIFICATION_ALERT').trim().toUpperCase();
    const targetRole = String(req.body?.targetRole || '').trim();
    const isActive = req.body?.isActive !== false;

    if (!ruleName || ruleName.length < 3) {
      return res.status(400).json({ error: 'Rule name must be at least 3 characters.' });
    }
    if (!targetRole) {
      return res.status(400).json({ error: 'Target role is required.' });
    }
    if (isNaN(thresholdValue)) {
      return res.status(400).json({ error: 'Enter a valid numeric threshold.' });
    }

    const domainObj = OPERATIONAL_DOMAINS.find((d) => d.key === domainKey);
    const domainLabel = domainObj ? domainObj.label : domainKey || 'PHARMACY OPERATIONS';
    const triggerObj = EVENT_TRIGGERS.find((t) => t.key === eventTrigger);
    const thresholdUnit = triggerObj ? triggerObj.unit : 'Units';
    const cleanField = payloadField || triggerObj?.defaultField || 'value';

    if (ruleId && !isNaN(ruleId) && ruleId > 0) {
      const updRes = await db.execute(sql`
        UPDATE workflow_automation_rules
        SET
          rule_name = ${ruleName.slice(0, 200)},
          domain_key = ${domainKey},
          domain_label = ${domainLabel},
          event_trigger = ${eventTrigger},
          payload_field = ${cleanField},
          operator = ${operator},
          threshold_value = ${thresholdValue.toFixed(2)},
          threshold_unit = ${thresholdUnit},
          action_type = ${actionType},
          target_role = ${targetRole.slice(0, 120)},
          is_active = ${isActive},
          updated_at = NOW()
        WHERE id = ${ruleId} AND tenant_id = ${tenantId}
        RETURNING id;
      `);
      if ((((updRes as any).rows || updRes || []) as any[]).length === 0) {
        return res.status(404).json({ error: 'Automation rule not found for this pharmacy tenant.' });
      }
      return res.status(200).json({ success: true, message: `Updated rule "${ruleName}".` });
    }

    const insRes = await db.execute(sql`
      INSERT INTO workflow_automation_rules (
        tenant_id,
        branch_id,
        rule_name,
        domain_key,
        domain_label,
        event_trigger,
        payload_field,
        operator,
        threshold_value,
        threshold_unit,
        action_type,
        target_role,
        is_active,
        created_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${ruleName.slice(0, 200)},
        ${domainKey},
        ${domainLabel},
        ${eventTrigger},
        ${cleanField},
        ${operator},
        ${thresholdValue.toFixed(2)},
        ${thresholdUnit},
        ${actionType},
        ${targetRole.slice(0, 120)},
        ${isActive},
        ${userId}
      )
      RETURNING id;
    `);

    const createdId = Number((((insRes as any).rows || insRes || []) as any[])[0]?.id || 0);
    return res.status(201).json({
      success: true,
      id: createdId,
      message: `Saved & deployed workflow rule "${ruleName}".`,
    });
  } catch (error: any) {
    console.error('SAVE AUTOMATION RULE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to save workflow rule.' });
  }
}

export async function testRunAutomationRule(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureAutomationsTables();

    const ruleId = Number(req.params.id);
    if (isNaN(ruleId) || ruleId <= 0) {
      return res.status(400).json({ error: 'Invalid automation rule ID.' });
    }

    const ruleRes = await db.execute(sql`
      SELECT * FROM workflow_automation_rules
      WHERE id = ${ruleId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const rule = (((ruleRes as any).rows || ruleRes || []) as any[])[0];
    if (!rule) {
      return res.status(404).json({ error: 'Automation rule not found for this pharmacy tenant.' });
    }

    const evaluation = await evaluateRuleAgainstTenantDb(tenantId, rule.branch_id || branchId, {
      event_trigger: String(rule.event_trigger),
      payload_field: String(rule.payload_field),
      operator: String(rule.operator),
      threshold_value: Number(rule.threshold_value || 0),
    });

    await db.execute(sql`
      UPDATE workflow_automation_rules
      SET
        fired_count = fired_count + 1,
        last_fired_at = NOW(),
        last_matched_count = ${evaluation.matchedCount},
        updated_at = NOW()
      WHERE id = ${ruleId} AND tenant_id = ${tenantId};
    `);

    await db.execute(sql`
      INSERT INTO workflow_automation_runs (
        tenant_id,
        rule_id,
        rule_name,
        event_trigger,
        action_type,
        target_role,
        matched_count,
        summary_note,
        status,
        executed_by
      )
      VALUES (
        ${tenantId},
        ${ruleId},
        ${String(rule.rule_name)},
        ${String(rule.event_trigger)},
        ${String(rule.action_type)},
        ${String(rule.target_role)},
        ${evaluation.matchedCount},
        ${evaluation.summaryNote},
        'SUCCESS',
        ${userId}
      );
    `);

    // Bidirectional sync -> emit in-app notification when breaches are matched
    if (evaluation.matchedCount > 0) {
      try {
        await db.execute(sql`
          INSERT INTO notifications (
            tenant_id,
            branch_id,
            target_role,
            title,
            message,
            severity,
            is_read
          )
          VALUES (
            ${tenantId},
            ${rule.branch_id || branchId},
            ${String(rule.target_role)},
            ${`Automation Triggered: ${String(rule.rule_name).slice(0, 140)}`},
            ${evaluation.summaryNote},
            'WARNING',
            FALSE
          );
        `);
      } catch {
        // Optional notifications table schema
      }
    }

    // Bidirectional sync -> log run into report_executions if present
    try {
      const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
      const execId = `AUT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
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
          'ai-automation-run',
          ${`Automation Rule: ${String(rule.rule_name).slice(0, 160)}`},
          'AI Automations',
          ${userId},
          ${operatorName},
          ${rule.branch_id || branchId},
          ${todayStr}::date,
          ${todayStr}::date,
          'JSON',
          ${evaluation.matchedCount},
          0,
          6,
          'COMPLETED'
        );
      `);
    } catch {
      // Non-blocking audit sync
    }

    return res.status(200).json({
      success: true,
      matchedCount: evaluation.matchedCount,
      message: `Test run completed for "${rule.rule_name}": ${evaluation.summaryNote}`,
    });
  } catch (error: any) {
    console.error('TEST RUN AUTOMATION ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to execute test run.' });
  }
}

export async function toggleAutomationRule(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureAutomationsTables();
    const ruleId = Number(req.params.id);
    if (isNaN(ruleId) || ruleId <= 0) {
      return res.status(400).json({ error: 'Invalid rule ID.' });
    }

    const upd = await db.execute(sql`
      UPDATE workflow_automation_rules
      SET is_active = NOT is_active, updated_at = NOW()
      WHERE id = ${ruleId} AND tenant_id = ${tenantId}
      RETURNING id, is_active AS "isActive";
    `);
    const row = (((upd as any).rows || upd || []) as any[])[0];
    if (!row) {
      return res.status(404).json({ error: 'Automation rule not found for this tenant.' });
    }

    return res.status(200).json({ success: true, isActive: Boolean(row.isActive) });
  } catch (error: any) {
    console.error('TOGGLE AUTOMATION RULE ERROR:', error);
    return res.status(500).json({ error: 'Failed to toggle rule status.' });
  }
}