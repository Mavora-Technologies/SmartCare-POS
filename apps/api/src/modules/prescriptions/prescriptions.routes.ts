import { Router } from 'express';
import { getPrescriptions, createPrescription, dispensePrescription } from './prescriptions.controller';

const router = Router();

router.get('/', getPrescriptions);
router.post('/', createPrescription); // <-- THIS MUST BE PRESENT
router.post('/:id/dispense', dispensePrescription);

export default router;