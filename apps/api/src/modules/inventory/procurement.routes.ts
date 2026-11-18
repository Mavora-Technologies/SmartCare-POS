import { Router } from 'express';
import { getSupplierInvoices, createSupplierInvoice } from './procurement/invoices.controller';

const router = Router();

// Matches the fetch('/api/inventory/procurement/invoices') in your frontend
router.get('/invoices', getSupplierInvoices);
router.post('/invoices', createSupplierInvoice);

export default router;