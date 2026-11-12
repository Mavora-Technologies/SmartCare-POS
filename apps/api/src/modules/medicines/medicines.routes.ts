import { Router } from 'express';
import { getMedicines, createMedicine, updateMedicine, deleteMedicine } from './medicines.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getMedicines);
router.post('/', requireEnterpriseContext, createMedicine);
router.put('/:id', requireEnterpriseContext, updateMedicine);
router.delete('/:id', requireEnterpriseContext, deleteMedicine);

export default router;