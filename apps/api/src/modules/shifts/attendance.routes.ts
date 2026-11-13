import { Router } from 'express';
import { getAttendanceLogs, clockIn, clockOut } from './attendance.controller';

const router = Router();
router.get('/', getAttendanceLogs);
router.post('/clock-in', clockIn);
router.put('/clock-out/:id', clockOut);
export default router;