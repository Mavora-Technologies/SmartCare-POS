import { Router } from 'express';
import { getDrawers, openDrawer, closeDrawer } from './cash-drawers.controller';

const router = Router();
router.get('/', getDrawers);
router.post('/open', openDrawer);
router.put('/close/:id', closeDrawer);
export default router;