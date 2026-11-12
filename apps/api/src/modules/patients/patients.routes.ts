import { Router } from 'express';
import { getPatients, createPatient, updatePatient, deletePatient } from './patients.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getPatients);
router.post('/', requireEnterpriseContext, createPatient);
router.put('/:id', requireEnterpriseContext, updatePatient);
router.delete('/:id', requireEnterpriseContext, deletePatient);

export default router;