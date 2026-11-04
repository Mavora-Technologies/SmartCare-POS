"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getReportsHandler = void 0;
const db_1 = require("../../config/db");
const drizzle_orm_1 = require("drizzle-orm");
const reports_schema_1 = require("./reports.schema");
// IMPORTANT: Ensure this path correctly points to your schema.ts file
const schema_1 = require("../../db/schema");
const getReportsHandler = async (req, res) => {
    try {
        const currentTenantId = parseInt(req.headers['x-tenant-id']) || 1;
        // 1. Validate query parameters using Zod
        const queryValidation = reports_schema_1.reportQuerySchema.safeParse(req.query);
        if (!queryValidation.success) {
            return res.status(400).json({
                error: 'Invalid query parameters',
                details: queryValidation.error.format()
            });
        }
        const reportType = queryValidation.data.type;
        const startDate = queryValidation.data.startDate ? new Date(queryValidation.data.startDate) : new Date(new Date().setHours(0, 0, 0, 0));
        const endDate = queryValidation.data.endDate ? new Date(queryValidation.data.endDate) : new Date();
        endDate.setHours(23, 59, 59, 999);
        let reportData = {
            type: reportType,
            title: '',
            columns: [],
            rows: []
        };
        switch (reportType) {
            case 'inventory':
                reportData.title = 'Stock Valuation & Expiry Report';
                reportData.columns = ['Medicine Name', 'Batch Number', 'Stock Qty', 'Unit Cost (KES)', 'Total Value (KES)', 'Expiry Date'];
                const invData = await db_1.db.select({
                    medicineName: schema_1.medicines.medicineName,
                    batchNumber: schema_1.medicineBatches.batchNumber,
                    stockQty: schema_1.medicineBatches.currentQuantity,
                    unitCost: schema_1.medicinePrices.unitPurchaseCost,
                    expiryDate: schema_1.medicineBatches.expiryDate
                })
                    .from(schema_1.medicineBatches)
                    .innerJoin(schema_1.medicines, (0, drizzle_orm_1.eq)(schema_1.medicineBatches.medicineId, schema_1.medicines.id))
                    .leftJoin(schema_1.medicinePrices, (0, drizzle_orm_1.eq)(schema_1.medicines.id, schema_1.medicinePrices.medicineId))
                    .where((0, drizzle_orm_1.eq)(schema_1.medicineBatches.tenantId, currentTenantId))
                    .orderBy(schema_1.medicineBatches.expiryDate);
                reportData.rows = invData.map(item => {
                    const cost = Number(item.unitCost || 0);
                    const qty = Number(item.stockQty || 0);
                    return [
                        item.medicineName,
                        item.batchNumber,
                        String(qty),
                        cost.toFixed(2),
                        (cost * qty).toFixed(2),
                        item.expiryDate || 'N/A'
                    ];
                });
                break;
            case 'financial':
                reportData.title = 'Financial & Gross Margin Summary';
                reportData.columns = ['Transaction Date', 'Receipt #', 'Payment Method', 'Revenue (KES)', 'COGS (KES)', 'Gross Profit (KES)'];
                const finResult = await db_1.db.execute((0, drizzle_orm_1.sql) `
          SELECT 
            s.created_at, 
            s.receipt_number, 
            COALESCE(p.payment_method, 'Unknown') as payment_method, 
            s.total as revenue,
            COALESCE(SUM(si.quantity * mp.unit_purchase_cost), 0) as cogs
          FROM sales s
          LEFT JOIN payments p ON s.id = p.sale_id
          LEFT JOIN sale_items si ON s.id = si.sale_id
          LEFT JOIN medicine_prices mp ON si.medicine_id = mp.medicine_id
          WHERE s.tenant_id = ${currentTenantId} 
            AND s.created_at >= ${startDate} 
            AND s.created_at <= ${endDate}
          GROUP BY s.id, p.payment_method
          ORDER BY s.created_at DESC
        `);
                reportData.rows = finResult.rows.map((r) => {
                    const rev = Number(r.revenue || 0);
                    const cogs = Number(r.cogs || 0);
                    return [
                        new Date(r.created_at).toLocaleString(),
                        r.receipt_number,
                        r.payment_method.toUpperCase(),
                        rev.toFixed(2),
                        cogs.toFixed(2),
                        (rev - cogs).toFixed(2)
                    ];
                });
                break;
            case 'insurance':
                reportData.title = 'Third-Party Payer Claims Reconciliation';
                reportData.columns = ['Claim ID', 'Patient Name', 'Provider', 'Policy Number', 'Claim Amount (KES)', 'Status'];
                const insData = await db_1.db.select({
                    claimRef: schema_1.insuranceClaims.claimReference,
                    patientName: schema_1.customers.name,
                    provider: schema_1.insuranceProviders.providerName,
                    policyNum: schema_1.insurancePolicies.policyNumber,
                    amount: schema_1.insuranceClaims.totalClaimAmount,
                    status: schema_1.insuranceClaims.status
                })
                    .from(schema_1.insuranceClaims)
                    .innerJoin(schema_1.insurancePolicies, (0, drizzle_orm_1.eq)(schema_1.insuranceClaims.policyId, schema_1.insurancePolicies.id))
                    .innerJoin(schema_1.customers, (0, drizzle_orm_1.eq)(schema_1.insurancePolicies.customerId, schema_1.customers.id))
                    .innerJoin(schema_1.insuranceProviders, (0, drizzle_orm_1.eq)(schema_1.insuranceClaims.providerId, schema_1.insuranceProviders.id))
                    .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.insuranceClaims.tenantId, currentTenantId), (0, drizzle_orm_1.gte)(schema_1.insuranceClaims.createdAt, startDate), (0, drizzle_orm_1.lte)(schema_1.insuranceClaims.createdAt, endDate)))
                    .orderBy((0, drizzle_orm_1.desc)(schema_1.insuranceClaims.createdAt));
                reportData.rows = insData.map(claim => [
                    claim.claimRef || 'N/A',
                    claim.patientName,
                    claim.provider,
                    claim.policyNum,
                    Number(claim.amount || 0).toFixed(2),
                    claim.status ? claim.status.toUpperCase() : 'PENDING'
                ]);
                break;
            case 'sales':
            default:
                reportData.type = 'sales';
                reportData.title = 'Detailed Sales Summary Report';
                reportData.columns = ['Receipt Number', 'Date & Time', 'Payment Method', 'Items Count', 'Total (KES)'];
                const salesResult = await db_1.db.execute((0, drizzle_orm_1.sql) `
          SELECT 
            s.receipt_number, 
            s.created_at, 
            COALESCE(p.payment_method, 'Unknown') as payment_method, 
            COUNT(si.id) as items_count, 
            s.total 
          FROM sales s
          LEFT JOIN payments p ON s.id = p.sale_id
          LEFT JOIN sale_items si ON s.id = si.sale_id
          WHERE s.tenant_id = ${currentTenantId} 
            AND s.created_at >= ${startDate} 
            AND s.created_at <= ${endDate}
          GROUP BY s.id, p.payment_method
          ORDER BY s.created_at DESC
        `);
                reportData.rows = salesResult.rows.map((r) => [
                    r.receipt_number,
                    new Date(r.created_at).toLocaleString(),
                    r.payment_method.toUpperCase(),
                    String(r.items_count),
                    Number(r.total || 0).toFixed(2)
                ]);
                break;
        }
        return res.json({ tenantId: currentTenantId, ...reportData });
    }
    catch (error) {
        console.error('Error fetching reports:', error);
        return res.status(500).json({ error: 'Failed to generate report data' });
    }
};
exports.getReportsHandler = getReportsHandler;
