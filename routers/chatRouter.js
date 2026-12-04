import { Router } from 'express';
import {
  getRooms,
  getOrCreateRoom,
  getMessages,
  sendMessage,
} from '../controllers/chatController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/rooms', getRooms);
router.post('/rooms', getOrCreateRoom);
router.get('/rooms/:roomId/messages', getMessages);
router.post('/rooms/:roomId/messages', sendMessage);

export default router;
