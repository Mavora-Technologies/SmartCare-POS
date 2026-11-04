import { Router, Request, Response } from 'express';
import { login, register } from './auth.controller';

const router = Router();

// Fallback GET route
router.get('/', async (req: Request, res: Response) => {
  try {
    return res.json([]);
  } catch (error) {
    console.error('Database error:', error);
    return res.json([]);
  }
});

// Secure Login POST route 
router.post('/login', async (req: Request, res: Response) => {
  try {
    await Promise.resolve(login(req, res));
  } catch (error: any) {
    console.error('Login controller execution error:', error);
    if (!res.headersSent) {
      return res.status(500).json({ 
        error: error.message || 'Internal Server Error during authentication' 
      });
    }
  }
});

// Secure Register POST route
router.post('/register', async (req: Request, res: Response) => {
  try {
    await Promise.resolve(register(req, res));
  } catch (error: any) {
    console.error('Register controller execution error:', error);
    if (!res.headersSent) {
      return res.status(500).json({ 
        error: error.message || 'Internal Server Error during registration' 
      });
    }
  }
});

export default router;