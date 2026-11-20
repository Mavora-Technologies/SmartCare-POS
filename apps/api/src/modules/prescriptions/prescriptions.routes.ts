import { Router } from 'express';
import {
  getPrescriptions,
  createPrescription,
  updatePrescription,
  deletePrescription,
  dispensePrescription,
  getPrescribers,
  getFacilities,
} from './prescriptions.controller';

const router = Router();

router.get('/', getPrescriptions);
router.post('/', createPrescription);
router.get('/prescribers', getPrescribers);
router.get('/facilities', getFacilities);
router.put('/:id', updatePrescription);
router.delete('/:id', deletePrescription);
router.post('/:id/dispense', dispensePrescription);

export default router;