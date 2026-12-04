import { Router } from 'express';
import { uploadMedia } from '../controllers/uploadController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { uploadCvOrDoc } from '../middlewares/uploadMiddleware.js';

const router = Router();

router.post('/', requireAuth, uploadCvOrDoc.single('file'), uploadMedia);

export default router;
