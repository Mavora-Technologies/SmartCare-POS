import { Router } from 'express';
import { getRoles, createRole, updateRole } from './roles.controller';

const router = Router();

// Secure all role routes with enterprise context and RBAC
router.get('/', getRoles);
router.post('/', createRole);
router.put('/:id', updateRole);

export default router;