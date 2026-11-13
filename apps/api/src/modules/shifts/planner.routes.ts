import { Router } from 'express';
import { getSchedules, createSchedule, deleteSchedule } from './planner.controller';

const router = Router();

router.get('/', getSchedules);
router.post('/', createSchedule);
router.delete('/:id', deleteSchedule);

export default router;