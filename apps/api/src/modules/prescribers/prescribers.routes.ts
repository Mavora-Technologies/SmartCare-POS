import { Router } from 'express';
import { getPrescribers } from './prescribers.controller';

const router = Router();
router.get('/', getPrescribers);
export default router;