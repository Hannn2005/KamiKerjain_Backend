import { Router } from 'express';
import {
  sendAiMessage,
  getAiHistory,
  clearAiHistory,
} from '../controllers/geminiController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/chat', getAiHistory);
router.post('/chat', sendAiMessage);
router.delete('/chat', clearAiHistory);

export default router;
