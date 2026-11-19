import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let reconTablesInitialized = false;

async function ensureReconciliationTables() {
  if (reconTablesInitialized) return;

  // Ensure treasury_settlements exists for bidirectional sync
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS treasury_settlements (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      document_number VARCHAR(64) NOT NULL,
      flow_direction VARCHAR(20) NOT NULL,
      payment_method VARCHAR(100) NOT NULL,
      clearing_channel VARCHAR(150) NOT NULL,
      reference_code VARCHAR(150),
      amount NUMERIC(14, 2) NOT NULL,
      supplier_id INTEGER,
      supplier_invoice_id INTEGER,
      origin_payment_id INTEGER,
      counterparty_name VARCHAR(255),
      counterparty_ref VARCHAR(150),
      description TEXT,
      clearing_status VARCHAR(40) DEFAULT 'POSTED_UNRECONCILED',
      reconciled_at TIMESTAMP,
      reconciled_by INTEGER,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS bank_statement_imports (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      statement_ref VARCHAR(120) NOT NULL,
      clearing_channel VARCHAR(150) NOT NULL,
      statement_date DATE,
      opening_balance NUMERIC(14, 2) DEFAULT 0,
      closing_balance NUMERIC(14, 2) DEFAULT 0,
      line_count INTEGER DEFAULT 0,
      imported_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS bank_statement_lines (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      import_id INTEGER NOT NULL REFERENCES bank_statement_imports(id) ON DELETE CASCADE,
      clearing_channel VARCHAR(150) NOT NULL,
      transaction_date DATE,
      reference_code VARCHAR(150),
      description TEXT,
      amount NUMERIC(14, 2) NOT NULL,
      match_status VARCHAR(30) NOT NULL DEFAULT 'UNMATCHED',
      matched_settlement_id INTEGER,
      matched_at TIMESTAMP,
      matched_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_bank_stmt_lines_tenant_status
    ON bank_statement_lines (tenant_id, match_status, created_at DESC);
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_bank_stmt_imports_tenant
    ON bank_statement_imports (tenant_id, created_at DESC);
  `);

  reconTablesInitialized = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user;
  const rawTenant = Number(user?.tenantId ?? req.body?.tenantId ?? 0);
  const rawBranch = Number(user?.branchId ?? req.body?.branchId ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 0);

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    branchId: !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null,
    userId: !isNaN(rawUser) && rawUser > 0 ? rawUser : null,
  };
}

function mapChannelLabel(method: string | null): string {
  const m = (method || '').toLowerCase();
  if (!m) return 'Unspecified Channel';
  if (m.includes('mpesa') || m.includes('m-pesa')) return 'M-Pesa Clearing';
  if (m.includes('card') || m.includes('pdq')) return 'Card Clearing';
  if (m.includes('bank') || m.includes('eft') || m.includes('rtgs')) return 'Bank Transfer Clearing';
  if (m.includes('insurance') || m.includes('sha') || m.includes('nhif')) return 'Insurance / SHA Clearing';
  if (m.includes('cash')) return 'POS Cash Drawer Register';
  return method as string;
}

function normalizeChannelGroup(channel: string): string {
  const c = (channel || '').toLowerCase();
  if (c.includes('mpesa') || c.includes('m-pesa') || c.includes('paybill') || c.includes('till')) return 'mpesa';
  if (c.includes('card') || c.includes('pdq')) return 'card';
  if (c.includes('bank') || c.includes('eft') || c.includes('rtgs')) return 'bank';
  if (c.includes('insurance') || c.includes('sha') || c.includes('nhif')) return 'insurance';
  if (c.includes('cash')) return 'cash';
  return c.trim();
}

async function fetchUnreconciledBookItems(tenantId: number) {
  // 1. Existing treasury_settlements rows (both unreconciled and reconciled IDs for dedupe)
  const tsRes = await db.execute(sql`
    SELECT
      ts.id,
      ts.document_number AS "documentNumber",
      ts.flow_direction AS "flowDirection",
      ts.payment_method AS "paymentMethod",
      ts.clearing_channel AS "clearingChannel",
      ts.reference_code AS "referenceCode",
      ts.amount,
      ts.origin_payment_id AS "originPaymentId",
      COALESCE(
        NULLIF(TRIM(ts.counterparty_name), ''),
        NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
        NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
        NULLIF(TRIM(to_jsonb(s)->>'name'), '')
      ) AS "counterpartyName",
      COALESCE(
        NULLIF(TRIM(ts.counterparty_ref), ''),
        NULLIF(TRIM(si.invoice_number), '')
      ) AS "counterpartyRef",
      ts.description,
      ts.clearing_status AS "clearingStatus",
      ts.reconciled_at AS "reconciledAt",
      ts.created_at AS "createdAt"
    FROM treasury_settlements ts
    LEFT JOIN suppliers s ON ts.supplier_id = s.id AND s.tenant_id = ${tenantId}
    LEFT JOIN supplier_invoices si ON ts.supplier_invoice_id = si.id AND si.tenant_id = ${tenantId}
    WHERE ts.tenant_id = ${tenantId}
    ORDER BY ts.created_at DESC;
  `);

  const allTs: any[] = ((tsRes as any).rows || tsRes || []) as any[];
  const syncedOriginIds = new Set(
    allTs
      .filter((r) => r.originPaymentId !== null && r.originPaymentId !== undefined)
      .map((r) => Number(r.originPaymentId))
  );

  const unreconciledTreasury = allTs
    .filter((r) => r.clearingStatus !== 'RECONCILED')
    .map((r) => {
      const absAmount = Number(r.amount || 0);
      const signedAmount = r.flowDirection === 'OUTBOUND_AP' ? -absAmount : absAmount;
      return {
        id: String(r.id),
        numericId: Number(r.id),
        sourceType: 'TREASURY_DOCUMENT' as const,
        originPaymentId: r.originPaymentId ? Number(r.originPaymentId) : null,
        documentNumber: r.documentNumber,
        flowDirection: r.flowDirection,
        paymentMethod: r.paymentMethod,
        clearingChannel: r.clearingChannel,
        referenceCode: r.referenceCode || null,
        counterpartyName: r.counterpartyName || null,
        counterpartyRef: r.counterpartyRef || null,
        description: r.description || null,
        amount: absAmount,
        signedAmount,
        createdAt: r.createdAt,
      };
    });

  // 2. Live unreconciled POS payments strictly scoped via INNER JOIN sales
  let unreconciledPos: any[] = [];
  try {
    const posRes = await db.execute(sql`
      SELECT
        p.id,
        p.sale_id AS "saleId",
        p.payment_method AS "paymentMethod",
        p.amount AS "rawAmount",
        p.status,
        COALESCE(
          NULLIF(TRIM(to_jsonb(p)->>'transaction_reference'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'mpesa_receipt_number'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'mpesa_code'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'reference'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'receipt_number'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), '')
        ) AS "referenceCode",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '')
        ) AS "customerName",
        COALESCE(p.created_at, NOW()) AS "createdAt"
      FROM payments p
      INNER JOIN sales s ON p.sale_id = s.id
      WHERE s.tenant_id = ${tenantId}
        AND LOWER(COALESCE(p.status, 'completed')) NOT IN ('failed', 'cancelled', 'void')
      ORDER BY p.created_at DESC
      LIMIT 250;
    `);

    const rawPos: any[] = ((posRes as any).rows || posRes || []) as any[];
    unreconciledPos = rawPos
      .filter((p) => !syncedOriginIds.has(Number(p.id)))
      .map((p) => {
        const absAmount = Number(p.rawAmount || 0);
        return {
          id: `pos-${p.id}`,
          numericId: null,
          sourceType: 'POS_PAYMENT' as const,
          originPaymentId: Number(p.id),
          documentNumber: `PMT-${String(p.id).padStart(6, '0')}`,
          flowDirection: 'INBOUND_AR',
          paymentMethod: p.paymentMethod || 'Unspecified',
          clearingChannel: mapChannelLabel(p.paymentMethod),
          referenceCode: p.referenceCode || null,
          counterpartyName: p.customerName || null,
          counterpartyRef: p.saleId ? `POS Sale #${p.saleId}` : `Payment #${p.id}`,
          description: null,
          amount: absAmount,
          signedAmount: absAmount,
          createdAt: p.createdAt,
        };
      });
  } catch (posErr: any) {
    console.warn('Reconciliation POS sync warning:', posErr.message);
  }

  const combined = [...unreconciledTreasury, ...unreconciledPos].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return { unreconciledBook: combined, allTreasuryRows: allTs };
}

async function resolveAndClearBookItem(
  tenantId: number,
  branchId: number | null,
  userId: number | null,
  bookId: string,
  bookSourceType: string,
  originPaymentId?: number | null
) {
  if (bookSourceType === 'POS_PAYMENT' || String(bookId).startsWith('pos-')) {
    const rawPosId = Number(originPaymentId || String(bookId).replace('pos-', ''));
    if (!rawPosId || isNaN(rawPosId)) {
      throw new Error('Invalid POS payment identifier.');
    }

    const verifyPos = await db.execute(sql`
      SELECT
        p.id,
        p.sale_id AS "saleId",
        p.payment_method AS "paymentMethod",
        p.amount AS "rawAmount",
        COALESCE(
          NULLIF(TRIM(to_jsonb(p)->>'transaction_reference'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'mpesa_receipt_number'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'mpesa_code'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'reference'), ''),
          NULLIF(TRIM(to_jsonb(p)->>'receipt_number'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), '')
        ) AS "referenceCode",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '')
        ) AS "customerName",
        COALESCE(p.created_at, NOW()) AS "createdAt"
      FROM payments p
      INNER JOIN sales s ON p.sale_id = s.id
      WHERE p.id = ${rawPosId} AND s.tenant_id = ${tenantId}
      LIMIT 1;
    `);

    const posRow = (((verifyPos as any).rows || verifyPos || []) as any[])[0];
    if (!posRow) {
      throw new Error('POS payment not found in your pharmacy tenant.');
    }

    // Idempotency check
    const existingCheck = await db.execute(sql`
      SELECT id, amount FROM treasury_settlements
      WHERE tenant_id = ${tenantId} AND origin_payment_id = ${posRow.id}
      LIMIT 1;
    `);
    const existingRow = (((existingCheck as any).rows || existingCheck || []) as any[])[0];
    if (existingRow) {
      await db.execute(sql`
        UPDATE treasury_settlements
        SET clearing_status = 'RECONCILED', reconciled_at = NOW(), reconciled_by = ${userId}
        WHERE id = ${existingRow.id} AND tenant_id = ${tenantId};
      `);
      return {
        settlementId: Number(existingRow.id),
        signedAmount: Number(existingRow.amount || 0),
        clearingChannel: mapChannelLabel(posRow.paymentMethod),
        documentNumber: `PMT-${String(posRow.id).padStart(6, '0')}`,
      };
    }

    const amount = Number(posRow.rawAmount || 0);
    const docNum = `PMT-${String(posRow.id).padStart(6, '0')}`;
    const channel = mapChannelLabel(posRow.paymentMethod);

    const inserted = await db.execute(sql`
      INSERT INTO treasury_settlements (
        tenant_id,
        branch_id,
        document_number,
        flow_direction,
        payment_method,
        clearing_channel,
        reference_code,
        amount,
        origin_payment_id,
        counterparty_name,
        counterparty_ref,
        description,
        clearing_status,
        reconciled_at,
        reconciled_by,
        created_by,
        created_at
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${docNum},
        'INBOUND_AR',
        ${posRow.paymentMethod || 'Unspecified'},
        ${channel},
        ${posRow.referenceCode || null},
        ${amount.toFixed(2)},
        ${posRow.id},
        ${posRow.customerName || null},
        ${posRow.saleId ? `POS Sale #${posRow.saleId}` : `Payment #${posRow.id}`},
        'Reconciled via Bank Statement Workbench',
        'RECONCILED',
        NOW(),
        ${userId},
        ${userId},
        ${posRow.createdAt}
      )
      RETURNING id;
    `);

    const newId = (((inserted as any).rows || inserted || []) as any[])[0].id;
    return {
      settlementId: Number(newId),
      signedAmount: amount,
      clearingChannel: channel,
      documentNumber: docNum,
    };
  }

  // Existing treasury_settlements record
  const docId = Number(bookId);
  if (isNaN(docId) || docId <= 0) {
    throw new Error('Invalid treasury settlement document ID.');
  }

  const updateRes = await db.execute(sql`
    UPDATE treasury_settlements
    SET
      clearing_status = 'RECONCILED',
      reconciled_at = NOW(),
      reconciled_by = ${userId}
    WHERE id = ${docId} AND tenant_id = ${tenantId}
    RETURNING id, document_number AS "documentNumber", flow_direction AS "flowDirection", amount, clearing_channel AS "clearingChannel";
  `);

  const updated = (((updateRes as any).rows || updateRes || []) as any[])[0];
  if (!updated) {
    throw new Error('Treasury book document not found for this pharmacy tenant.');
  }

  const absAmt = Number(updated.amount || 0);
  return {
    settlementId: Number(updated.id),
    signedAmount: updated.flowDirection === 'OUTBOUND_AP' ? -absAmt : absAmt,
    clearingChannel: updated.clearingChannel,
    documentNumber: updated.documentNumber,
  };
}

export async function getReconciliationWorkbench(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureReconciliationTables();

    const [{ unreconciledBook, allTreasuryRows }, linesRes] = await Promise.all([
      fetchUnreconciledBookItems(tenantId),
      db.execute(sql`
        SELECT
          l.id,
          l.import_id AS "importId",
          i.statement_ref AS "statementRef",
          l.clearing_channel AS "clearingChannel",
          l.transaction_date AS "transactionDate",
          l.reference_code AS "referenceCode",
          l.description,
          l.amount,
          l.match_status AS "matchStatus",
          l.matched_settlement_id AS "matchedSettlementId",
          l.matched_at AS "matchedAt",
          l.created_at AS "createdAt"
        FROM bank_statement_lines l
        INNER JOIN bank_statement_imports i
          ON l.import_id = i.id AND i.tenant_id = ${tenantId}
        WHERE l.tenant_id = ${tenantId}
        ORDER BY COALESCE(l.transaction_date, l.created_at::date) DESC, l.id DESC
        LIMIT 300;
      `),
    ]);

    const allStatementLines: any[] = (((linesRes as any).rows || linesRes || []) as any[]).map(
      (l: any) => ({
        ...l,
        amount: Number(l.amount || 0),
      })
    );

    const unmatchedBankLines = allStatementLines.filter((l) => l.matchStatus === 'UNMATCHED');

    // Build Cleared History from reconciled treasury settlements joined to matched statement lines
    const statementBySettlementId: { [id: number]: any } = {};
    for (const line of allStatementLines) {
      if (line.matchedSettlementId) {
        statementBySettlementId[Number(line.matchedSettlementId)] = line;
      }
    }

    const clearedHistory = allTreasuryRows
      .filter((r) => r.clearingStatus === 'RECONCILED')
      .map((r) => {
        const matchedLine = statementBySettlementId[Number(r.id)] || null;
        const absAmount = Number(r.amount || 0);
        const signedAmount = r.flowDirection === 'OUTBOUND_AP' ? -absAmount : absAmount;
        return {
          id: Number(r.id),
          documentNumber: r.documentNumber,
          flowDirection: r.flowDirection,
          paymentMethod: r.paymentMethod,
          clearingChannel: r.clearingChannel,
          referenceCode: r.referenceCode || null,
          counterpartyName: r.counterpartyName || null,
          counterpartyRef: r.counterpartyRef || null,
          description: r.description || null,
          amount: absAmount,
          signedAmount,
          reconciledAt: r.reconciledAt || r.createdAt,
          statementLine: matchedLine
            ? {
                id: matchedLine.id,
                statementRef: matchedLine.statementRef,
                referenceCode: matchedLine.referenceCode,
                description: matchedLine.description,
                amount: matchedLine.amount,
                transactionDate: matchedLine.transactionDate,
                matchStatus: matchedLine.matchStatus,
              }
            : null,
        };
      });

    // Discover real tenant clearing channels across book & statements
    const channelSet = new Set();
    for (const b of unreconciledBook) {
      if (b.clearingChannel) channelSet.add(b.clearingChannel);
    }
    for (const r of allTreasuryRows) {
      if (r.clearingChannel) channelSet.add(r.clearingChannel);
    }
    for (const l of allStatementLines) {
      if (l.clearingChannel) channelSet.add(l.clearingChannel);
    }

    const bookNetTotal = unreconciledBook.reduce((sum, b) => sum + Number(b.signedAmount || 0), 0);
    const bankNetTotal = unmatchedBankLines.reduce((sum, l) => sum + Number(l.amount || 0), 0);

    return res.status(200).json({
      summary: {
        unreconciledBookCount: unreconciledBook.length,
        unreconciledBookTotal: bookNetTotal,
        unmatchedBankCount: unmatchedBankLines.length,
        unmatchedBankTotal: bankNetTotal,
        reconciliationVariance: bookNetTotal - bankNetTotal,
        clearedCount: clearedHistory.length,
      },
      channels: Array.from(channelSet),
      unreconciledBook,
      unmatchedBankLines,
      clearedHistory,
    });
  } catch (error: any) {
    console.error('RECONCILIATION WORKBENCH FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load bank reconciliation workbench.' });
  }
}

export async function importBankStatementFeed(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureReconciliationTables();

    const {
      clearingChannel,
      statementRef,
      openingBalance,
      closingBalance,
      statementDate,
      lines,
    } = req.body;

    if (!clearingChannel?.trim() || !statementRef?.trim()) {
      return res.status(400).json({ error: 'Target clearing channel and statement reference # are required.' });
    }

    if (!Array.isArray(lines) || lines.length === 0) {
      return res.status(400).json({ error: 'Add or parse at least one bank statement transaction line before committing.' });
    }

    const validLines: any[] = [];
    for (const raw of lines) {
      const amt = Number(raw.amount);
      if (isNaN(amt) || amt === 0) continue;
      validLines.push({
        transactionDate: raw.transactionDate ? String(raw.transactionDate).slice(0, 10) : null,
        referenceCode: raw.referenceCode ? String(raw.referenceCode).trim().slice(0, 150) : null,
        description: raw.description ? String(raw.description).trim() : null,
        amount: amt,
      });
    }

    if (validLines.length === 0) {
      return res.status(400).json({ error: 'No valid non-zero transaction lines found to import.' });
    }

    const formattedStmtDate = statementDate ? String(statementDate).slice(0, 10) : null;

    const importRes = await db.execute(sql`
      INSERT INTO bank_statement_imports (
        tenant_id,
        branch_id,
        statement_ref,
        clearing_channel,
        statement_date,
        opening_balance,
        closing_balance,
        line_count,
        imported_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${statementRef.trim()},
        ${clearingChannel.trim()},
        ${formattedStmtDate},
        ${Number(openingBalance || 0).toFixed(2)},
        ${Number(closingBalance || 0).toFixed(2)},
        ${validLines.length},
        ${userId}
      )
      RETURNING *;
    `);

    const statementImport = (((importRes as any).rows || importRes || []) as any[])[0];

    for (const line of validLines) {
      await db.execute(sql`
        INSERT INTO bank_statement_lines (
          tenant_id,
          import_id,
          clearing_channel,
          transaction_date,
          reference_code,
          description,
          amount,
          match_status
        )
        VALUES (
          ${tenantId},
          ${statementImport.id},
          ${clearingChannel.trim()},
          ${line.transactionDate},
          ${line.referenceCode},
          ${line.description},
          ${line.amount.toFixed(2)},
          'UNMATCHED'
        );
      `);
    }

    return res.status(201).json({
      success: true,
      message: `Imported ${validLines.length} bank statement line(s) under ${statementRef.trim()}.`,
      importRecord: statementImport,
      importedCount: validLines.length,
    });
  } catch (error: any) {
    console.error('BANK STATEMENT IMPORT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to import bank statement feed.' });
  }
}

export async function matchBookAndStatementLine(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureReconciliationTables();

    const {
      bookId,
      bookSourceType,
      originPaymentId,
      statementLineId,
      recordVarianceAsFee,
    } = req.body;

    if (!bookId || !statementLineId) {
      return res.status(400).json({ error: 'Select both an ERP book payment and a bank statement line to pair.' });
    }

    const lineId = Number(statementLineId);
    const lineRes = await db.execute(sql`
      SELECT * FROM bank_statement_lines
      WHERE id = ${lineId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const bankLine = (((lineRes as any).rows || lineRes || []) as any[])[0];
    if (!bankLine) {
      return res.status(404).json({ error: 'Bank statement line not found for this pharmacy tenant.' });
    }
    if (bankLine.match_status !== 'UNMATCHED') {
      return res.status(409).json({ error: 'This bank statement line has already been matched and cleared.' });
    }

    // 1. Clear the book payment in treasury_settlements
    const clearedBook = await resolveAndClearBookItem(
      tenantId,
      branchId,
      userId,
      String(bookId),
      String(bookSourceType || 'TREASURY_DOCUMENT'),
      originPaymentId
    );

    const bankSigned = Number(bankLine.amount || 0);
    const variance = Number((bankSigned - clearedBook.signedAmount).toFixed(2));

    // Guard against accidental mismatched amounts unless explicitly recording fee variance
    if (Math.abs(variance) >= 0.01 && !recordVarianceAsFee) {
      return res.status(400).json({
        error: `Amount mismatch of KES ${Math.abs(variance).toFixed(2)}. Enable fee discrepancy write-off to post the variance as a bank/M-Pesa charge.`,
      });
    }

    // 2. Mark bank statement line as MATCHED
    await db.execute(sql`
      UPDATE bank_statement_lines
      SET
        match_status = 'MATCHED',
        matched_settlement_id = ${clearedBook.settlementId},
        matched_at = NOW(),
        matched_by = ${userId}
      WHERE id = ${lineId} AND tenant_id = ${tenantId};
    `);

    // 3. If a fee discrepancy was approved, post an audited reconciled adjustment entry to treasury_settlements
    let feeAdjustmentDoc = null;
    if (Math.abs(variance) >= 0.01 && recordVarianceAsFee) {
      const isCharge = variance < 0;
      const feeDocNum = `FEE-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
      const feeRes = await db.execute(sql`
        INSERT INTO treasury_settlements (
          tenant_id,
          branch_id,
          document_number,
          flow_direction,
          payment_method,
          clearing_channel,
          reference_code,
          amount,
          counterparty_name,
          counterparty_ref,
          description,
          clearing_status,
          reconciled_at,
          reconciled_by,
          created_by
        )
        VALUES (
          ${tenantId},
          ${branchId},
          ${feeDocNum},
          ${isCharge ? 'OUTBOUND_AP' : 'INBOUND_AR'},
          'Bank / Gateway Fee Adjustment',
          ${bankLine.clearing_channel || clearedBook.clearingChannel},
          ${bankLine.reference_code || clearedBook.documentNumber},
          ${Math.abs(variance).toFixed(2)},
          ${isCharge ? 'Bank / M-Pesa Transaction Tariff' : 'Bank Credit Adjustment'},
          ${clearedBook.documentNumber},
          ${`Reconciliation fee variance resolved against ${clearedBook.documentNumber}`},
          'RECONCILED',
          NOW(),
          ${userId},
          ${userId}
        )
        RETURNING *;
      `);
      feeAdjustmentDoc = (((feeRes as any).rows || feeRes || []) as any[])[0];
    }

    return res.status(200).json({
      success: true,
      message: 'Book payment and bank statement line paired and cleared.',
      settlementId: clearedBook.settlementId,
      feeAdjustmentDoc,
    });
  } catch (error: any) {
    console.error('RECONCILIATION MATCH ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to pair and clear transactions.' });
  }
}

export async function autoMatchReconciliation(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureReconciliationTables();

    const channelFilter = req.body?.clearingChannel ? String(req.body.clearingChannel).trim() : '';

    const [{ unreconciledBook }, linesRes] = await Promise.all([
      fetchUnreconciledBookItems(tenantId),
      db.execute(sql`
        SELECT * FROM bank_statement_lines
        WHERE tenant_id = ${tenantId} AND match_status = 'UNMATCHED'
        ORDER BY COALESCE(transaction_date, created_at::date) ASC, id ASC;
      `),
    ]);

    const unmatchedLines: any[] = ((linesRes as any).rows || linesRes || []) as any[];
    const candidateBooks = channelFilter
      ? unreconciledBook.filter((b) => b.clearingChannel === channelFilter)
      : unreconciledBook;
    const candidateLines = channelFilter
      ? unmatchedLines.filter((l) => l.clearing_channel === channelFilter)
      : unmatchedLines;

    const usedBookIds = new Set();
    const matchedPairs: any[] = [];

    for (const line of candidateLines) {
      const lineAmount = Number(line.amount || 0);
      const lineRef = (line.reference_code || '').trim().toLowerCase();
      const lineChannelGroup = normalizeChannelGroup(line.clearing_channel || '');
      const lineTime = line.transaction_date
        ? new Date(line.transaction_date).getTime()
        : new Date(line.created_at).getTime();

      const amountCandidates = candidateBooks.filter(
        (b) => !usedBookIds.has(b.id) && Math.abs(Number(b.signedAmount) - lineAmount) < 0.01
      );

      if (amountCandidates.length === 0) continue;

      let chosenBook: any = null;

      // Priority 1: Exact non-empty reference code + exact amount match
      if (lineRef) {
        const refMatches = amountCandidates.filter((b) => {
          const bRef = (b.referenceCode || '').trim().toLowerCase();
          const bDoc = (b.documentNumber || '').trim().toLowerCase();
          const bCounterRef = (b.counterpartyRef || '').trim().toLowerCase();
          return bRef === lineRef || bDoc === lineRef || bCounterRef === lineRef;
        });
        if (refMatches.length === 1) {
          chosenBook = refMatches[0];
        }
      }

      // Priority 2: Unambiguous channel + exact amount + within 3 days
      if (!chosenBook) {
        const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
        const closeMatches = amountCandidates.filter((b) => {
          const bGroup = normalizeChannelGroup(b.clearingChannel || '');
          const bTime = new Date(b.createdAt).getTime();
          const channelOk = !lineChannelGroup || !bGroup || lineChannelGroup === bGroup;
          const dateOk = isNaN(lineTime) || isNaN(bTime) || Math.abs(bTime - lineTime) <= threeDaysMs;
          return channelOk && dateOk;
        });
        if (closeMatches.length === 1) {
          chosenBook = closeMatches[0];
        }
      }

      if (!chosenBook) continue;

      const cleared = await resolveAndClearBookItem(
        tenantId,
        branchId,
        userId,
        chosenBook.id,
        chosenBook.sourceType,
        chosenBook.originPaymentId
      );

      await db.execute(sql`
        UPDATE bank_statement_lines
        SET
          match_status = 'MATCHED',
          matched_settlement_id = ${cleared.settlementId},
          matched_at = NOW(),
          matched_by = ${userId}
        WHERE id = ${line.id} AND tenant_id = ${tenantId};
      `);

      usedBookIds.add(chosenBook.id);
      matchedPairs.push({
        bookDocument: chosenBook.documentNumber,
        statementLineId: line.id,
        amount: lineAmount,
      });
    }

    return res.status(200).json({
      success: true,
      matchedCount: matchedPairs.length,
      matchedPairs,
      message:
        matchedPairs.length > 0
          ? `Auto-matched and cleared ${matchedPairs.length} transaction pair(s).`
          : 'No unambiguous exact matches found. Select a pair manually to reconcile.',
    });
  } catch (error: any) {
    console.error('RECONCILIATION AUTO-MATCH ERROR:', error);
    return res.status(500).json({ error: error.message || 'Auto-match engine failed.' });
  }
}

export async function recordUnrecordedStatementLine(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureReconciliationTables();

    const lineId = Number(req.params.id);
    if (isNaN(lineId) || lineId <= 0) {
      return res.status(400).json({ error: 'Invalid statement line ID.' });
    }

    const { category, notes } = req.body;

    const lineRes = await db.execute(sql`
      SELECT * FROM bank_statement_lines
      WHERE id = ${lineId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const bankLine = (((lineRes as any).rows || lineRes || []) as any[])[0];
    if (!bankLine) {
      return res.status(404).json({ error: 'Bank statement line not found for this pharmacy tenant.' });
    }
    if (bankLine.match_status !== 'UNMATCHED') {
      return res.status(409).json({ error: 'Statement line is already reconciled.' });
    }

    const signedAmt = Number(bankLine.amount || 0);
    const isDebit = signedAmt < 0;
    const absAmt = Math.abs(signedAmt);
    const docNum = `${isDebit ? 'FEE' : 'CR'}-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const counterpartyLabel =
      category?.trim() || (isDebit ? 'Bank / M-Pesa Charge' : 'Direct Bank Credit / Remittance');

    const settleRes = await db.execute(sql`
      INSERT INTO treasury_settlements (
        tenant_id,
        branch_id,
        document_number,
        flow_direction,
        payment_method,
        clearing_channel,
        reference_code,
        amount,
        counterparty_name,
        counterparty_ref,
        description,
        clearing_status,
        reconciled_at,
        reconciled_by,
        created_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${docNum},
        ${isDebit ? 'OUTBOUND_AP' : 'INBOUND_AR'},
        ${isDebit ? 'Bank / M-Pesa Charge' : 'Direct Bank Credit'},
        ${bankLine.clearing_channel},
        ${bankLine.reference_code || null},
        ${absAmt.toFixed(2)},
        ${counterpartyLabel},
        ${bankLine.reference_code || docNum},
        ${notes?.trim() || bankLine.description || 'Posted directly from Bank Reconciliation Workbench'},
        'RECONCILED',
        NOW(),
        ${userId},
        ${userId}
      )
      RETURNING id;
    `);

    const settlementId = (((settleRes as any).rows || settleRes || []) as any[])[0].id;

    await db.execute(sql`
      UPDATE bank_statement_lines
      SET
        match_status = ${isDebit ? 'FEE_WRITTEN_OFF' : 'MATCHED'},
        matched_settlement_id = ${settlementId},
        matched_at = NOW(),
        matched_by = ${userId}
      WHERE id = ${lineId} AND tenant_id = ${tenantId};
    `);

    return res.status(201).json({
      success: true,
      message: `Recorded ${docNum} into Treasury Settlements and cleared statement line.`,
      settlementId,
    });
  } catch (error: any) {
    console.error('RECORD STATEMENT ADJUSTMENT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to record bank statement adjustment.' });
  }
}