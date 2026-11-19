import { Router } from 'express';
import {
  getStaffPerformanceTower,
  createFormalAppraisal,
} from './performance.controller';
import {
  getWorkforceDirectory,
  provisionEmployee,
  resetEmployeePassword,
  updateEmployeePin,
  toggleEmployeeStatus,
  getEnterpriseRoles,
  createEnterpriseRole,
  getShiftsAndAttendance,
  scheduleStaffShift,
  publishWeekShifts,
  copyPriorWeekShifts,
  clockAttendanceAction,
  getShiftHandovers,
  createShiftHandover,
  acknowledgeShiftHandover,
  getCashDrawers,
  openTillFloat,
  closeTillFloat,
} from './staff-workforce.controller';

const router = Router();

// Workforce & Employee Directory
router.get('/directory', getWorkforceDirectory);
router.post('/employees', provisionEmployee);
router.patch('/employees/:id/password', resetEmployeePassword);
router.patch('/employees/:id/pin', updateEmployeePin);
router.patch('/employees/:id/toggle', toggleEmployeeStatus);

// Role Clearances & Access Authority Matrix
router.get('/roles', getEnterpriseRoles);
router.post('/roles', createEnterpriseRole);

// Weekly Shift Planner & Attendance
router.get('/shifts', getShiftsAndAttendance);
router.post('/shifts', scheduleStaffShift);
router.post('/shifts/publish-week', publishWeekShifts);
router.post('/shifts/copy-prior-week', copyPriorWeekShifts);
router.patch('/shifts/:id/clock', clockAttendanceAction);

// Manager Shift Handover Console
router.get('/handovers', getShiftHandovers);
router.post('/handovers', createShiftHandover);
router.patch('/handovers/:id/acknowledge', acknowledgeShiftHandover);

// Cash Drawer Custodians & Terminal Allocations
router.get('/cash-drawers', getCashDrawers);
router.post('/cash-drawers/open', openTillFloat);
router.post('/cash-drawers/:id/close', closeTillFloat);

// Workforce Performance & KPI Evaluation Tower
router.get('/performance', getStaffPerformanceTower);
router.post('/performance/appraisals', createFormalAppraisal);

export default router;