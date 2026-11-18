import { Router } from 'express';
// FIX: Point the import into the procurement folder where the controller now lives
import { getSupplierInvoices, createSupplierInvoice } from './procurement/invoices.controller';

const router = Router();

router.get('/', getSupplierInvoices);
router.post('/', createSupplierInvoice);

export default router;