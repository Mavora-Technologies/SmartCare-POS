import { Router } from 'express';
import { 
  getEmployees, 
  getRoles, 
  getShiftSchedules, 
  getAttendanceLogs, 
  getShiftHandovers, 
  getCashierShifts 
} from './shifts.controller';

const router = Router();

router.get('/employees', getEmployees);
router.get('/roles', getRoles);
router.get('/shifts', getShiftSchedules);
router.get('/attendance', getAttendanceLogs);
router.get('/handovers', getShiftHandovers);
router.get('/cashier-shifts', getCashierShifts);

export default router;