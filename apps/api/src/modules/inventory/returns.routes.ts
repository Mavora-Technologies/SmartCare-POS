import { Router } from 'express';
import { getSupplierReturns, createSupplierReturn } from './returns.controller';

const router = Router();

router.get('/', getSupplierReturns);
router.post('/', createSupplierReturn);

export default router;