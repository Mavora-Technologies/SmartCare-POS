import { Router } from 'express';
import { getPrescriptions, createPrescription, dispensePrescription } from './prescriptions.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getPrescriptions);
router.post('/', requireEnterpriseContext, createPrescription);
router.post('/:id/dispense', requireEnterpriseContext, dispensePrescription);

export default router;