import { Router } from 'express';
import { getHandovers, createHandover } from './handovers.controller';

const router = Router();
router.get('/', getHandovers);
router.post('/', createHandover);
export default router;