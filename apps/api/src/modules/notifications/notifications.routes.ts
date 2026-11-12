import { Router } from 'express';
import { getNotifications, toggleReadStatus, markAllAsRead } from './notifications.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getNotifications);
router.put('/read-all', requireEnterpriseContext, markAllAsRead);
router.patch('/:id/toggle-read', requireEnterpriseContext, toggleReadStatus);

export default router;