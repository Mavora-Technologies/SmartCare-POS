import { Router } from 'express';
import { getSupplierInvoices } from './invoices.controller';

const router = Router();

router.get('/invoices', getSupplierInvoices);

export default router;