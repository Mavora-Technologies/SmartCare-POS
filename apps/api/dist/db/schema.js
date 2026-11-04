"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aiApprovals = exports.aiRecommendations = exports.forecastRuns = exports.taxInvoices = exports.auditLogs = exports.cashierShifts = exports.supplierInvoices = exports.purchaseOrderItems = exports.purchaseOrders = exports.insuranceClaims = exports.insurancePolicies = exports.insuranceProviders = exports.customers = exports.dispensingItems = exports.dispensingRecords = exports.prescriptionItems = exports.prescriptions = exports.prescribers = exports.patients = exports.payments = exports.saleItems = exports.sales = exports.stockMovements = exports.inventoryBalances = exports.medicineBatches = exports.suppliers = exports.medicinePrices = exports.medicines = exports.medicineCategories = exports.users = exports.terminals = exports.branches = exports.tenants = exports.movementTypeEnum = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
exports.movementTypeEnum = (0, pg_core_1.pgEnum)('movement_type', [
    'opening_stock', 'purchase_receipt', 'sale', 'dispensing',
    'return', 'branch_transfer', 'adjustment', 'stocktake',
    'damage', 'expiry', 'recall', 'quarantine'
]);
// 1. Core Organization
exports.tenants = (0, pg_core_1.pgTable)('tenants', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tradingName: (0, pg_core_1.varchar)('trading_name', { length: 255 }).notNull(),
    kraPin: (0, pg_core_1.varchar)('kra_pin', { length: 50 }),
    ppbLicense: (0, pg_core_1.varchar)('ppb_license', { length: 100 }),
    isActive: (0, pg_core_1.boolean)('is_active').default(false),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.branches = (0, pg_core_1.pgTable)('branches', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchName: (0, pg_core_1.varchar)('branch_name', { length: 255 }).notNull(),
    location: (0, pg_core_1.varchar)('location', { length: 255 }),
    isActive: (0, pg_core_1.boolean)('is_active').default(true),
});
exports.terminals = (0, pg_core_1.pgTable)('terminals', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    terminalName: (0, pg_core_1.varchar)('terminal_name', { length: 100 }).notNull(),
    isActive: (0, pg_core_1.boolean)('is_active').default(true),
});
exports.users = (0, pg_core_1.pgTable)('users', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id),
    name: (0, pg_core_1.varchar)('name', { length: 255 }).notNull(),
    email: (0, pg_core_1.varchar)('email', { length: 255 }).unique().notNull(),
    passwordHash: (0, pg_core_1.varchar)('password_hash', { length: 255 }).notNull(),
    role: (0, pg_core_1.varchar)('role', { length: 50 }).notNull(),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// 2. Catalog & Pricing
exports.medicineCategories = (0, pg_core_1.pgTable)('medicine_categories', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    name: (0, pg_core_1.varchar)('name', { length: 255 }).notNull(),
    description: (0, pg_core_1.text)('description'),
});
exports.medicines = (0, pg_core_1.pgTable)('medicines', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    categoryId: (0, pg_core_1.integer)('category_id').references(() => exports.medicineCategories.id),
    medicineName: (0, pg_core_1.varchar)('medicine_name', { length: 255 }).notNull(),
    genericName: (0, pg_core_1.varchar)('generic_name', { length: 255 }),
    activeIngredients: (0, pg_core_1.text)('active_ingredients'),
    sku: (0, pg_core_1.varchar)('sku', { length: 100 }),
    barcode: (0, pg_core_1.varchar)('barcode', { length: 100 }),
    dosageForm: (0, pg_core_1.varchar)('dosage_form', { length: 100 }),
    strength: (0, pg_core_1.varchar)('strength', { length: 100 }),
    packSize: (0, pg_core_1.integer)('pack_size').default(1),
    unitOfMeasure: (0, pg_core_1.varchar)('unit_of_measure', { length: 50 }),
    prescriptionClass: (0, pg_core_1.varchar)('prescription_class', { length: 50 }),
    imageUrl: (0, pg_core_1.varchar)('image_url', { length: 255 }),
    isArchived: (0, pg_core_1.boolean)('is_archived').default(false),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.medicinePrices = (0, pg_core_1.pgTable)('medicine_prices', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id),
    unitPurchaseCost: (0, pg_core_1.decimal)('unit_purchase_cost', { precision: 10, scale: 2 }),
    unitSellingPrice: (0, pg_core_1.decimal)('unit_selling_price', { precision: 10, scale: 2 }).notNull(),
    packPurchaseCost: (0, pg_core_1.decimal)('pack_purchase_cost', { precision: 10, scale: 2 }),
    packSellingPrice: (0, pg_core_1.decimal)('pack_selling_price', { precision: 10, scale: 2 }),
    effectiveDate: (0, pg_core_1.timestamp)('effective_date').defaultNow(),
});
// 3. Suppliers
exports.suppliers = (0, pg_core_1.pgTable)('suppliers', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    companyName: (0, pg_core_1.varchar)('company_name', { length: 255 }).notNull(),
    contactPerson: (0, pg_core_1.varchar)('contact_person', { length: 255 }),
    phone: (0, pg_core_1.varchar)('phone', { length: 50 }),
    email: (0, pg_core_1.varchar)('email', { length: 255 }),
    taxPin: (0, pg_core_1.varchar)('tax_pin', { length: 100 }),
    paymentTerms: (0, pg_core_1.varchar)('payment_terms', { length: 100 }),
    outstandingBalance: (0, pg_core_1.decimal)('outstanding_balance', { precision: 12, scale: 2 }).default('0.00'),
    isActive: (0, pg_core_1.boolean)('is_active').default(true),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// 4. Inventory & Batches
exports.medicineBatches = (0, pg_core_1.pgTable)('medicine_batches', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    batchNumber: (0, pg_core_1.varchar)('batch_number', { length: 100 }).notNull(),
    supplierId: (0, pg_core_1.integer)('supplier_id').references(() => exports.suppliers.id),
    manufacturingDate: (0, pg_core_1.date)('manufacturing_date'),
    expiryDate: (0, pg_core_1.date)('expiry_date').notNull(),
    receivedDate: (0, pg_core_1.timestamp)('received_date').defaultNow(),
    initialQuantity: (0, pg_core_1.integer)('initial_quantity').notNull(),
    currentQuantity: (0, pg_core_1.integer)('current_quantity').notNull(),
    isQuarantined: (0, pg_core_1.boolean)('is_quarantined').default(false),
});
exports.inventoryBalances = (0, pg_core_1.pgTable)('inventory_balances', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    totalQuantity: (0, pg_core_1.integer)('total_quantity').notNull().default(0),
    reorderThreshold: (0, pg_core_1.integer)('reorder_threshold').default(10),
    targetStockLevel: (0, pg_core_1.integer)('target_stock_level').default(50),
});
exports.stockMovements = (0, pg_core_1.pgTable)('stock_movements', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    batchId: (0, pg_core_1.integer)('batch_id').references(() => exports.medicineBatches.id).notNull(),
    userId: (0, pg_core_1.integer)('user_id').references(() => exports.users.id).notNull(),
    movementType: (0, exports.movementTypeEnum)('movement_type').notNull(),
    quantity: (0, pg_core_1.integer)('quantity').notNull(),
    reference: (0, pg_core_1.varchar)('reference', { length: 255 }),
    notes: (0, pg_core_1.text)('notes'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// 5. Sales & POS
exports.sales = (0, pg_core_1.pgTable)('sales', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    terminalId: (0, pg_core_1.integer)('terminal_id').references(() => exports.terminals.id).notNull().default(1),
    cashierId: (0, pg_core_1.integer)('cashier_id').references(() => exports.users.id).notNull(),
    receiptNumber: (0, pg_core_1.varchar)('receipt_number', { length: 100 }).notNull().unique(),
    subtotal: (0, pg_core_1.decimal)('subtotal', { precision: 10, scale: 2 }).notNull(),
    discount: (0, pg_core_1.decimal)('discount', { precision: 10, scale: 2 }).default('0.00'),
    tax: (0, pg_core_1.decimal)('tax', { precision: 10, scale: 2 }).default('0.00'),
    total: (0, pg_core_1.decimal)('total', { precision: 10, scale: 2 }).notNull(),
    paymentStatus: (0, pg_core_1.varchar)('payment_status', { length: 50 }).default('pending'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.saleItems = (0, pg_core_1.pgTable)('sale_items', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    saleId: (0, pg_core_1.integer)('sale_id').references(() => exports.sales.id).notNull(),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    batchId: (0, pg_core_1.integer)('batch_id').references(() => exports.medicineBatches.id).notNull(),
    quantity: (0, pg_core_1.integer)('quantity').notNull(),
    unitSellingPrice: (0, pg_core_1.decimal)('unit_selling_price', { precision: 10, scale: 2 }).notNull(),
    subtotal: (0, pg_core_1.decimal)('subtotal', { precision: 10, scale: 2 }).notNull(),
});
exports.payments = (0, pg_core_1.pgTable)('payments', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    saleId: (0, pg_core_1.integer)('sale_id').references(() => exports.sales.id).notNull(),
    paymentMethod: (0, pg_core_1.varchar)('payment_method', { length: 50 }).notNull(),
    amount: (0, pg_core_1.decimal)('amount', { precision: 10, scale: 2 }).notNull(),
    providerReference: (0, pg_core_1.varchar)('provider_reference', { length: 255 }),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('completed'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// 6. Prescriptions & Clinical
exports.patients = (0, pg_core_1.pgTable)('patients', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    identifier: (0, pg_core_1.varchar)('identifier', { length: 100 }),
    name: (0, pg_core_1.varchar)('name', { length: 255 }).notNull(),
    phone: (0, pg_core_1.varchar)('phone', { length: 50 }),
    dateOfBirth: (0, pg_core_1.date)('date_of_birth'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.prescribers = (0, pg_core_1.pgTable)('prescribers', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    name: (0, pg_core_1.varchar)('name', { length: 255 }).notNull(),
    licenseNumber: (0, pg_core_1.varchar)('license_number', { length: 100 }),
    facility: (0, pg_core_1.varchar)('facility', { length: 255 }),
});
exports.prescriptions = (0, pg_core_1.pgTable)('prescriptions', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    patientId: (0, pg_core_1.integer)('patient_id').references(() => exports.patients.id).notNull(),
    prescriberId: (0, pg_core_1.integer)('prescriber_id').references(() => exports.prescribers.id),
    verificationStatus: (0, pg_core_1.varchar)('verification_status', { length: 50 }).default('pending'),
    dispensingStatus: (0, pg_core_1.varchar)('dispensing_status', { length: 50 }).default('pending'),
    verifiedBy: (0, pg_core_1.integer)('verified_by').references(() => exports.users.id),
    notes: (0, pg_core_1.text)('notes'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.prescriptionItems = (0, pg_core_1.pgTable)('prescription_items', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    prescriptionId: (0, pg_core_1.integer)('prescription_id').references(() => exports.prescriptions.id).notNull(),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    prescribedQuantity: (0, pg_core_1.integer)('prescribed_quantity').notNull(),
    instructions: (0, pg_core_1.text)('instructions'),
    refillAuthorized: (0, pg_core_1.integer)('refill_authorized').default(0),
});
exports.dispensingRecords = (0, pg_core_1.pgTable)('dispensing_records', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    prescriptionId: (0, pg_core_1.integer)('prescription_id').references(() => exports.prescriptions.id).notNull(),
    dispenserId: (0, pg_core_1.integer)('dispenser_id').references(() => exports.users.id).notNull(),
    dispensedAt: (0, pg_core_1.timestamp)('dispensed_at').defaultNow(),
});
exports.dispensingItems = (0, pg_core_1.pgTable)('dispensing_items', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    dispensingRecordId: (0, pg_core_1.integer)('dispensing_record_id').references(() => exports.dispensingRecords.id).notNull(),
    prescriptionItemId: (0, pg_core_1.integer)('prescription_item_id').references(() => exports.prescriptionItems.id).notNull(),
    batchId: (0, pg_core_1.integer)('batch_id').references(() => exports.medicineBatches.id).notNull(),
    dispensedQuantity: (0, pg_core_1.integer)('dispensed_quantity').notNull(),
});
// 7. Customers & Insurance
exports.customers = (0, pg_core_1.pgTable)('customers', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    name: (0, pg_core_1.varchar)('name', { length: 255 }).notNull(),
    phone: (0, pg_core_1.varchar)('phone', { length: 50 }),
    email: (0, pg_core_1.varchar)('email', { length: 255 }),
    customerType: (0, pg_core_1.varchar)('customer_type', { length: 50 }).default('retail'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.insuranceProviders = (0, pg_core_1.pgTable)('insurance_providers', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    providerName: (0, pg_core_1.varchar)('provider_name', { length: 255 }).notNull(),
    contactPerson: (0, pg_core_1.varchar)('contact_person', { length: 255 }),
    supportEmail: (0, pg_core_1.varchar)('support_email', { length: 255 }),
    isActive: (0, pg_core_1.boolean)('is_active').default(true),
});
exports.insurancePolicies = (0, pg_core_1.pgTable)('insurance_policies', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    customerId: (0, pg_core_1.integer)('customer_id').references(() => exports.customers.id).notNull(),
    providerId: (0, pg_core_1.integer)('provider_id').references(() => exports.insuranceProviders.id).notNull(),
    policyNumber: (0, pg_core_1.varchar)('policy_number', { length: 100 }).notNull(),
    memberNumber: (0, pg_core_1.varchar)('member_number', { length: 100 }),
    principalMember: (0, pg_core_1.varchar)('principal_member', { length: 255 }),
    validUntil: (0, pg_core_1.date)('valid_until'),
    isActive: (0, pg_core_1.boolean)('is_active').default(true),
});
exports.insuranceClaims = (0, pg_core_1.pgTable)('insurance_claims', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    saleId: (0, pg_core_1.integer)('sale_id').references(() => exports.sales.id).notNull(),
    providerId: (0, pg_core_1.integer)('provider_id').references(() => exports.insuranceProviders.id).notNull(),
    policyId: (0, pg_core_1.integer)('policy_id').references(() => exports.insurancePolicies.id).notNull(),
    claimReference: (0, pg_core_1.varchar)('claim_reference', { length: 100 }).unique(),
    totalClaimAmount: (0, pg_core_1.decimal)('total_claim_amount', { precision: 10, scale: 2 }).notNull(),
    approvedAmount: (0, pg_core_1.decimal)('approved_amount', { precision: 10, scale: 2 }),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('prepared'),
    submittedAt: (0, pg_core_1.timestamp)('submitted_at'),
    reconciledAt: (0, pg_core_1.timestamp)('reconciled_at'),
    notes: (0, pg_core_1.text)('notes'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// 8. Purchasing
exports.purchaseOrders = (0, pg_core_1.pgTable)('purchase_orders', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    supplierId: (0, pg_core_1.integer)('supplier_id').references(() => exports.suppliers.id).notNull(),
    poNumber: (0, pg_core_1.varchar)('po_number', { length: 100 }).notNull().unique(),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('draft'),
    expectedDeliveryDate: (0, pg_core_1.date)('expected_delivery_date'),
    totalExpectedCost: (0, pg_core_1.decimal)('total_expected_cost', { precision: 12, scale: 2 }).notNull(),
    createdBy: (0, pg_core_1.integer)('created_by').references(() => exports.users.id).notNull(),
    approvedBy: (0, pg_core_1.integer)('approved_by').references(() => exports.users.id),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.purchaseOrderItems = (0, pg_core_1.pgTable)('purchase_order_items', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    purchaseOrderId: (0, pg_core_1.integer)('purchase_order_id').references(() => exports.purchaseOrders.id).notNull(),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    expectedQuantity: (0, pg_core_1.integer)('expected_quantity').notNull(),
    receivedQuantity: (0, pg_core_1.integer)('received_quantity').default(0),
    expectedUnitCost: (0, pg_core_1.decimal)('expected_unit_cost', { precision: 10, scale: 2 }).notNull(),
});
exports.supplierInvoices = (0, pg_core_1.pgTable)('supplier_invoices', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    supplierId: (0, pg_core_1.integer)('supplier_id').references(() => exports.suppliers.id).notNull(),
    purchaseOrderId: (0, pg_core_1.integer)('purchase_order_id').references(() => exports.purchaseOrders.id),
    invoiceNumber: (0, pg_core_1.varchar)('invoice_number', { length: 100 }).notNull(),
    invoiceTotal: (0, pg_core_1.decimal)('invoice_total', { precision: 12, scale: 2 }).notNull(),
    paymentStatus: (0, pg_core_1.varchar)('payment_status', { length: 50 }).default('unpaid'),
    dueDate: (0, pg_core_1.date)('due_date'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// 9. Compliance & Auditing
exports.cashierShifts = (0, pg_core_1.pgTable)('cashier_shifts', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    cashierId: (0, pg_core_1.integer)('cashier_id').references(() => exports.users.id).notNull(),
    openedAt: (0, pg_core_1.timestamp)('opened_at').defaultNow().notNull(),
    closedAt: (0, pg_core_1.timestamp)('closed_at'),
    openingCashBalance: (0, pg_core_1.decimal)('opening_cash_balance', { precision: 10, scale: 2 }).notNull(),
    expectedCashAmount: (0, pg_core_1.decimal)('expected_cash_amount', { precision: 10, scale: 2 }),
    actualCashAmount: (0, pg_core_1.decimal)('actual_cash_amount', { precision: 10, scale: 2 }),
    variance: (0, pg_core_1.decimal)('variance', { precision: 10, scale: 2 }),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('open'),
    reconciliationNotes: (0, pg_core_1.text)('reconciliation_notes'),
});
exports.auditLogs = (0, pg_core_1.pgTable)('audit_logs', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    userId: (0, pg_core_1.integer)('user_id').references(() => exports.users.id).notNull(),
    action: (0, pg_core_1.varchar)('action', { length: 100 }).notNull(),
    recordType: (0, pg_core_1.varchar)('record_type', { length: 100 }).notNull(),
    recordId: (0, pg_core_1.integer)('record_id').notNull(),
    previousValues: (0, pg_core_1.jsonb)('previous_values'),
    newValues: (0, pg_core_1.jsonb)('new_values'),
    reason: (0, pg_core_1.text)('reason'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.taxInvoices = (0, pg_core_1.pgTable)('tax_invoices', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    saleId: (0, pg_core_1.integer)('sale_id').references(() => exports.sales.id).notNull(),
    etimsInvoiceNumber: (0, pg_core_1.varchar)('etims_invoice_number', { length: 255 }),
    taxableAmount: (0, pg_core_1.decimal)('taxable_amount', { precision: 10, scale: 2 }).notNull(),
    taxAmount: (0, pg_core_1.decimal)('tax_amount', { precision: 10, scale: 2 }).notNull(),
    submissionStatus: (0, pg_core_1.varchar)('submission_status', { length: 50 }).default('pending'),
    integrationResponseLogs: (0, pg_core_1.jsonb)('integration_response_logs'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// 10. AI & Forecasting
exports.forecastRuns = (0, pg_core_1.pgTable)('forecast_runs', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').references(() => exports.branches.id).notNull().default(1),
    runDate: (0, pg_core_1.timestamp)('run_date').defaultNow(),
    analyzedPeriodDays: (0, pg_core_1.integer)('analyzed_period_days').notNull(),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('completed'),
});
exports.aiRecommendations = (0, pg_core_1.pgTable)('ai_recommendations', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => exports.tenants.id).notNull(),
    forecastRunId: (0, pg_core_1.integer)('forecast_run_id').references(() => exports.forecastRuns.id),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => exports.medicines.id).notNull(),
    recommendationType: (0, pg_core_1.varchar)('recommendation_type', { length: 50 }).notNull(),
    suggestedQuantity: (0, pg_core_1.integer)('suggested_quantity'),
    confidenceScore: (0, pg_core_1.decimal)('confidence_score', { precision: 5, scale: 2 }),
    explanation: (0, pg_core_1.text)('explanation').notNull(),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('pending_review'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.aiApprovals = (0, pg_core_1.pgTable)('ai_approvals', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    recommendationId: (0, pg_core_1.integer)('recommendation_id').references(() => exports.aiRecommendations.id).notNull(),
    reviewedBy: (0, pg_core_1.integer)('reviewed_by').references(() => exports.users.id).notNull(),
    actionTaken: (0, pg_core_1.varchar)('action_taken', { length: 50 }).notNull(),
    resultingPurchaseRequestId: (0, pg_core_1.integer)('resulting_purchase_request_id'),
    reviewNotes: (0, pg_core_1.text)('review_notes'),
    reviewedAt: (0, pg_core_1.timestamp)('reviewed_at').defaultNow(),
});
