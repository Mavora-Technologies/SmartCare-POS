import { pgTable, serial, varchar, timestamp, boolean, integer, decimal, text, date, jsonb, pgEnum } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';


export const movementTypeEnum = pgEnum('movement_type', [
  'opening_stock', 'purchase_receipt', 'sale', 'dispensing', 
  'return', 'branch_transfer', 'adjustment', 'stocktake', 
  'damage', 'expiry', 'recall', 'quarantine'
]);

// ==========================================
// 1. Core Organization
// ==========================================
export const tenants = pgTable('tenants', {
  id: serial('id').primaryKey(),
  tradingName: varchar('trading_name', { length: 255 }).notNull(),
  kraPin: varchar('kra_pin', { length: 50 }),
  ppbLicense: varchar('ppb_license', { length: 100 }),
  isActive: boolean('is_active').default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const branches = pgTable('branches', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchName: varchar('branch_name', { length: 255 }).notNull(),
  location: varchar('location', { length: 255 }),
  isActive: boolean('is_active').default(true),
});

export const terminals = pgTable('terminals', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  terminalName: varchar('terminal_name', { length: 100 }).notNull(), 
  isActive: boolean('is_active').default(true),
});

export const facilities = pgTable('facilities', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  address: varchar('address', { length: 255 }),
  phone: varchar('phone', { length: 50 }),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id),
  firstName: varchar('first_name', { length: 255 }).notNull(),
  lastName: varchar('last_name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).notNull().default('cashier'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Staff & Employees Module Schema
export const employees = pgTable('employees', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  employeeIdentifier: varchar('employee_identifier', { length: 50 }).notNull(),
  firstName: varchar('first_name', { length: 100 }).notNull(),
  lastName: varchar('last_name', { length: 100 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 50 }),
  jobTitle: varchar('job_title', { length: 100 }),
  department: varchar('department', { length: 100 }),
  employmentType: varchar('employment_type', { length: 50 }).default('FULL_TIME'),
  systemRole: varchar('system_role', { length: 100 }).default('CASHIER'),
  status: varchar('status', { length: 50 }).default('ACTIVE'),
  shiftStatus: varchar('shift_status', { length: 50 }).default('OFF_SHIFT'),
  posPinHash: varchar('pos_pin_hash', { length: 255 }),
  professionalRegistrationNumber: varchar('professional_registration_number', { length: 100 }),
  startDate: date('start_date'),
  emergencyContact: varchar('emergency_contact', { length: 255 }),
  suspensionReason: text('suspension_reason'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// RBAC & Custom Roles Schema
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  roleName: varchar('role_name', { length: 100 }).notNull(),
  roleSlug: varchar('role_slug', { length: 100 }).notNull(),
  description: text('description'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const rolePermissions = pgTable('role_permissions', {
  id: serial('id').primaryKey(),
  roleId: integer('role_id').references(() => roles.id, { onDelete: 'cascade' }).notNull(),
  permissionKey: varchar('permission_key', { length: 150 }).notNull(),
  isEnabled: boolean('is_enabled').default(true).notNull(),
});

// ==========================================
// 2. CENTRAL CATALOG & PRICING (Single Source of Truth)
// ==========================================
export const medicineCategories = pgTable('medicine_categories', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
});

export const medicines = pgTable('medicines', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  categoryId: integer('category_id').references(() => medicineCategories.id),
  medicineName: varchar('medicine_name', { length: 255 }).notNull(),
  genericName: varchar('generic_name', { length: 255 }),
  activeIngredients: text('active_ingredients'),
  sku: varchar('sku', { length: 100 }),
  barcode: varchar('barcode', { length: 100 }),
  dosageForm: varchar('dosage_form', { length: 100 }), 
  strength: varchar('strength', { length: 100 }),
  packSize: integer('pack_size').default(1),
  unitOfMeasure: varchar('unit_of_measure', { length: 50 }),
  prescriptionClass: varchar('prescription_class', { length: 50 }),
  imageUrl: varchar('image_url', { length: 255 }), 
  isArchived: boolean('is_archived').default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const medicinePrices = pgTable('medicine_prices', {
  id: serial('id').primaryKey(),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  unitPurchaseCost: decimal('unit_purchase_cost', { precision: 10, scale: 2 }),
  unitSellingPrice: decimal('unit_selling_price', { precision: 10, scale: 2 }).notNull(),
  packPurchaseCost: decimal('pack_purchase_cost', { precision: 10, scale: 2 }),
  packSellingPrice: decimal('pack_selling_price', { precision: 10, scale: 2 }),
  effectiveDate: timestamp('effective_date').defaultNow(),
});

// ==========================================
// 3. Suppliers
// ==========================================
export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  companyName: varchar('company_name', { length: 255 }).notNull(),
  contactPerson: varchar('contact_person', { length: 255 }),
  phone: varchar('phone', { length: 50 }),
  email: varchar('email', { length: 255 }),
  taxPin: varchar('tax_pin', { length: 100 }),
  paymentTerms: varchar('payment_terms', { length: 100 }),
  outstandingBalance: decimal('outstanding_balance', { precision: 12, scale: 2 }).default('0.00'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// 4. INVENTORY & BATCHES (Dynamically Linked)
// ==========================================
export const medicineBatches = pgTable('medicine_batches', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  batchNumber: varchar('batch_number', { length: 100 }).notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  manufacturingDate: date('manufacturing_date'),
  expiryDate: date('expiry_date').notNull(),
  receivedDate: timestamp('received_date').defaultNow(),
  initialQuantity: integer('initial_quantity').notNull(),
  currentQuantity: integer('current_quantity').notNull(),
  isQuarantined: boolean('is_quarantined').default(false),
});

export const inventoryBalances = pgTable('inventory_balances', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  totalQuantity: integer('total_quantity').notNull().default(0),
  reorderThreshold: integer('reorder_threshold').default(10),
  targetStockLevel: integer('target_stock_level').default(50),
});

export const stockMovements = pgTable('stock_movements', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  batchId: integer('batch_id').references(() => medicineBatches.id).notNull(),
  userId: integer('user_id').references(() => users.id).notNull(),
  movementType: movementTypeEnum('movement_type').notNull(),
  quantity: integer('quantity').notNull(),
  reference: varchar('reference', { length: 255 }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// 5. SALES & POS (Dynamically Linked)
// ==========================================
export const sales = pgTable('sales', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  terminalId: integer('terminal_id').references(() => terminals.id).notNull(),
  cashierId: integer('cashier_id').references(() => users.id).notNull(),
  receiptNumber: varchar('receipt_number', { length: 100 }).notNull().unique(),
  subtotal: decimal('subtotal', { precision: 10, scale: 2 }).notNull(),
  discount: decimal('discount', { precision: 10, scale: 2 }).default('0.00'),
  tax: decimal('tax', { precision: 10, scale: 2 }).default('0.00'),
  total: decimal('total', { precision: 10, scale: 2 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 50 }).default('pending'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const saleItems = pgTable('sale_items', {
  id: serial('id').primaryKey(),
  saleId: integer('sale_id').references(() => sales.id).notNull(),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  batchId: integer('batch_id').references(() => medicineBatches.id).notNull(),
  quantity: integer('quantity').notNull(),
  unitSellingPrice: decimal('unit_selling_price', { precision: 10, scale: 2 }).notNull(),
  subtotal: decimal('subtotal', { precision: 10, scale: 2 }).notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  saleId: integer('sale_id').references(() => sales.id).notNull(),
  paymentMethod: varchar('payment_method', { length: 50 }).notNull(),
  amount: decimal('amount', { precision: 10, scale: 2 }).notNull(),
  providerReference: varchar('provider_reference', { length: 255 }),
  status: varchar('status', { length: 50 }).default('completed'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// 6. Prescriptions & Clinical
// ==========================================
export const patients = pgTable('patients', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  identifier: varchar('identifier', { length: 100 }),
  name: varchar('name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 50 }),
  dateOfBirth: date('date_of_birth'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const prescribers = pgTable('prescribers', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  licenseNumber: varchar('license_number', { length: 100 }),
  facility: varchar('facility', { length: 255 }),
});

export const prescriptions = pgTable('prescriptions', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  patientId: integer('patient_id').references(() => patients.id).notNull(),
  patientName: varchar('patient_name', { length: 255 }), 
  prescriberId: integer('prescriber_id').references(() => prescribers.id),
  prescriberName: varchar('prescriber_name', { length: 255 }), 
  facility: varchar('facility', { length: 255 }), 
  status: varchar('status', { length: 50 }).default('PENDING_VERIFICATION').notNull(), 
  verificationStatus: varchar('verification_status', { length: 50 }).default('pending'),
  dispensingStatus: varchar('dispensing_status', { length: 50 }).default('pending'),
  verifiedBy: integer('verified_by').references(() => users.id),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const prescriptionItems = pgTable('prescription_items', {
  id: serial('id').primaryKey(),
  prescriptionId: integer('prescription_id').references(() => prescriptions.id).notNull(),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  medicineName: varchar('medicine_name', { length: 255 }), 
  prescribedQuantity: integer('prescribed_quantity').notNull(),
  instructions: text('instructions'),
  directions: text('directions'), 
  refillAuthorized: integer('refill_authorized').default(0),
});

export const dispensingRecords = pgTable('dispensing_records', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  prescriptionId: integer('prescription_id').references(() => prescriptions.id).notNull(),
  dispenserId: integer('dispenser_id').references(() => users.id).notNull(),
  dispensedAt: timestamp('dispensed_at').defaultNow(),
});

export const dispensingItems = pgTable('dispensing_items', {
  id: serial('id').primaryKey(),
  dispensingRecordId: integer('dispensing_record_id').references(() => dispensingRecords.id).notNull(),
  prescriptionItemId: integer('prescription_item_id').references(() => prescriptionItems.id).notNull(),
  batchId: integer('batch_id').references(() => medicineBatches.id).notNull(),
  dispensedQuantity: integer('dispensed_quantity').notNull(),
});

// ==========================================
// 7. Customers & Insurance
// ==========================================
export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 50 }),
  email: varchar('email', { length: 255 }),
  customerType: varchar('customer_type', { length: 50 }).default('retail'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const insuranceProviders = pgTable('insurance_providers', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  providerName: varchar('provider_name', { length: 255 }).notNull(),
  contactPerson: varchar('contact_person', { length: 255 }),
  supportEmail: varchar('support_email', { length: 255 }),
  isActive: boolean('is_active').default(true),
});

export const insurancePolicies = pgTable('insurance_policies', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').references(() => customers.id).notNull(),
  providerId: integer('provider_id').references(() => insuranceProviders.id).notNull(),
  policyNumber: varchar('policy_number', { length: 100 }).notNull(),
  memberNumber: varchar('member_number', { length: 100 }),
  principalMember: varchar('principal_member', { length: 255 }),
  validUntil: date('valid_until'),
  isActive: boolean('is_active').default(true),
});

export const insuranceClaims = pgTable('insurance_claims', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  saleId: integer('sale_id').references(() => sales.id),
  providerId: integer('provider_id').references(() => insuranceProviders.id).notNull(),
  patientId: integer('patient_id').references(() => patients.id).notNull(),
  policyNumber: varchar('policy_number', { length: 100 }).notNull(),
  claimAmount: decimal('claim_amount', { precision: 12, scale: 2 }).notNull(),
  status: varchar('status', { length: 50 }).default('PENDING'),
  submittedAt: timestamp('submitted_at').defaultNow(),
  createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// 8. Purchasing
// ==========================================
export const purchaseOrders = pgTable('purchase_orders', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id).notNull(),
  poNumber: varchar('po_number', { length: 100 }).notNull().unique(),
  status: varchar('status', { length: 50 }).default('draft'),
  expectedDeliveryDate: date('expected_delivery_date'),
  totalExpectedCost: decimal('total_expected_cost', { precision: 12, scale: 2 }).notNull(),
  createdBy: integer('created_by').references(() => users.id).notNull(),
  approvedBy: integer('approved_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow(),
});

export const purchaseOrderItems = pgTable('purchase_order_items', {
  id: serial('id').primaryKey(),
  purchaseOrderId: integer('purchase_order_id').references(() => purchaseOrders.id).notNull(),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  expectedQuantity: integer('expected_quantity').notNull(),
  receivedQuantity: integer('received_quantity').default(0),
  expectedUnitCost: decimal('expected_unit_cost', { precision: 10, scale: 2 }).notNull(),
});

export const supplierInvoices = pgTable('supplier_invoices', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id).notNull(),
  purchaseOrderId: integer('purchase_order_id').references(() => purchaseOrders.id),
  invoiceNumber: varchar('invoice_number', { length: 100 }).notNull(),
  invoiceTotal: decimal('invoice_total', { precision: 12, scale: 2 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 50 }).default('unpaid'),
  dueDate: date('due_date'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// 9. Compliance & Auditing
// ==========================================
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  userId: integer('user_id').references(() => users.id).notNull(),
  action: varchar('action', { length: 100 }).notNull(),
  recordType: varchar('record_type', { length: 100 }).notNull(),
  recordId: integer('record_id').notNull(),
  previousValues: jsonb('previous_values'),
  newValues: jsonb('new_values'),
  reason: text('reason'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const taxInvoices = pgTable('tax_invoices', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  saleId: integer('sale_id').references(() => sales.id).notNull(),
  etimsInvoiceNumber: varchar('etims_invoice_number', { length: 255 }),
  taxableAmount: decimal('taxable_amount', { precision: 10, scale: 2 }).notNull(),
  taxAmount: decimal('tax_amount', { precision: 10, scale: 2 }).notNull(),
  submissionStatus: varchar('submission_status', { length: 50 }).default('pending'),
  integrationResponseLogs: jsonb('integration_response_logs'),
  createdAt: timestamp('created_at').defaultNow(),
});

// NEW: Regulatory & Pharmacy Board Compliance Check
export const complianceEvents = pgTable('compliance_events', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  eventType: varchar('event_type', { length: 255 }).notNull(),
  status: varchar('status', { length: 50 }).notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// 10. AI & Forecasting
// ==========================================
export const forecastRuns = pgTable('forecast_runs', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  runDate: timestamp('run_date').defaultNow(),
  analyzedPeriodDays: integer('analyzed_period_days').notNull(),
  status: varchar('status', { length: 50 }).default('completed'),
});

export const aiRecommendations = pgTable('ai_recommendations', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  forecastRunId: integer('forecast_run_id').references(() => forecastRuns.id),
  medicineId: integer('medicine_id').references(() => medicines.id).notNull(),
  recommendationType: varchar('recommendation_type', { length: 50 }).notNull(),
  suggestedQuantity: integer('suggested_quantity'),
  confidenceScore: decimal('confidence_score', { precision: 5, scale: 2 }),
  explanation: text('explanation').notNull(),
  status: varchar('status', { length: 50 }).default('pending_review'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const aiApprovals = pgTable('ai_approvals', {
  id: serial('id').primaryKey(),
  recommendationId: integer('recommendation_id').references(() => aiRecommendations.id).notNull(),
  reviewedBy: integer('reviewed_by').references(() => users.id).notNull(),
  actionTaken: varchar('action_taken', { length: 50 }).notNull(),
  resultingPurchaseRequestId: integer('resulting_purchase_request_id'),
  reviewNotes: text('review_notes'),
  reviewedAt: timestamp('reviewed_at').defaultNow(),
});

// ==========================================
// 11. System & Notifications
// ==========================================
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  type: varchar('type', { length: 50 }).notNull(), 
  title: varchar('title', { length: 255 }).notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==========================================
// 12. Workforce, Shifts, & Cash Drawers
// ==========================================
export const shiftSchedules = pgTable('shift_schedules', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  employeeId: integer('employee_id').references(() => employees.id).notNull(),
  shiftDate: date('shift_date').notNull(),
  startTime: timestamp('start_time').notNull(),
  endTime: timestamp('end_time').notNull(),
  status: varchar('status', { length: 50 }).default('SCHEDULED'), 
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const attendanceLogs = pgTable('attendance_logs', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  employeeId: integer('employee_id').references(() => employees.id).notNull(),
  clockInTime: timestamp('clock_in_time').notNull(),
  clockOutTime: timestamp('clock_out_time'),
  biometricHash: varchar('biometric_hash', { length: 255 }),
  isLate: boolean('is_late').default(false),
  isEarlyLeave: boolean('is_early_leave').default(false),
  managerApprovalId: integer('manager_approval_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow(),
});

export const shiftHandovers = pgTable('shift_handovers', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  outgoingEmployeeId: integer('outgoing_employee_id').references(() => employees.id).notNull(),
  incomingEmployeeId: integer('incoming_employee_id').references(() => employees.id).notNull(),
  handoverTime: timestamp('handover_time').defaultNow().notNull(),
  cashBalanceTransferred: decimal('cash_balance_transferred', { precision: 12, scale: 2 }),
  operationalNotes: text('operational_notes'),
  status: varchar('status', { length: 50 }).default('COMPLETED'),
});

export const cashierShifts = pgTable('cashier_shifts', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  terminalId: integer('terminal_id').references(() => terminals.id).notNull(),
  cashierId: integer('cashier_id').references(() => users.id).notNull(),
  openedAt: timestamp('opened_at').defaultNow().notNull(),
  closedAt: timestamp('closed_at'),
  openingCashBalance: decimal('opening_cash_balance', { precision: 10, scale: 2 }).notNull(),
  expectedCashAmount: decimal('expected_cash_amount', { precision: 10, scale: 2 }),
  actualCashAmount: decimal('actual_cash_amount', { precision: 10, scale: 2 }),
  variance: decimal('variance', { precision: 10, scale: 2 }),
  status: varchar('status', { length: 50 }).default('open'), 
  reconciliationNotes: text('reconciliation_notes'),
  managerApprovalId: integer('manager_approval_id').references(() => users.id),
});
// Add and export this table in your schema file
export const stockTransportOrders = pgTable('stock_transport_orders', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').notNull(),
  stoNumber: varchar('sto_number', { length: 50 }).notNull().unique(),
  originBranch: varchar('origin_branch', { length: 150 }).notNull(),
  destinationBranch: varchar('destination_branch', { length: 150 }).notNull(),
  carrierFleet: varchar('carrier_fleet', { length: 50 }),
  driverName: varchar('driver_name', { length: 100 }),
  transferValuation: decimal('transfer_valuation', { precision: 12, scale: 2 }).notNull().default('0.00'),
  lossValuation: decimal('loss_valuation', { precision: 12, scale: 2 }).default('0.00'),
  status: varchar('status', { length: 50 }).notNull(),
  dispatchedDate: timestamp('dispatched_date', { withTimezone: true }).defaultNow(),
  receivedDate: timestamp('received_date', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});