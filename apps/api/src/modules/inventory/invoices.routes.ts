import { Router } from 'express';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import { getSupplierInvoices, createSupplierInvoice } from './procurement/invoices.controller';

const router = Router();

router.get('/', requireEnterpriseContext, getSupplierInvoices);
router.post('/', requireEnterpriseContext, createSupplierInvoice);

export default router;