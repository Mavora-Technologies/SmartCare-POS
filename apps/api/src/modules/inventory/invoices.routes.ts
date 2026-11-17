import { Router } from 'express';
import { getSupplierInvoices, createSupplierInvoice } from './invoices.controller';

const router = Router();

router.get('/', getSupplierInvoices);
router.post('/', createSupplierInvoice);

export default router;