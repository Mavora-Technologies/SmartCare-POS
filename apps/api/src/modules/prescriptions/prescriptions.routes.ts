import { Router } from 'express';
import { 
  getPrescriptions, 
  createPrescription, 
  dispensePrescription, 
  getPrescribers, 
  getFacilities 
} from './prescriptions.controller';

const router = Router();

router.get('/', getPrescriptions);
router.post('/', createPrescription);
router.post('/:id/dispense', dispensePrescription);
router.get('/prescribers', getPrescribers);
router.get('/facilities', getFacilities);

export default router;