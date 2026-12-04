import { Router } from 'express';
import {
  getAllJasa,
  getJasaById,
  createJasa,
  updateJasa,
  deleteJasa,
} from '../controllers/jasaController.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';
import { uploadImage } from '../middlewares/uploadMiddleware.js';

const router = Router();

router.get('/', getAllJasa);
router.get('/:id', getJasaById);
router.post('/', requireAuth, requireRole('penyedia', 'admin'), uploadImage.single('image'), createJasa);
router.put('/:id', requireAuth, requireRole('penyedia', 'admin'), uploadImage.single('image'), updateJasa);
router.patch('/:id', requireAuth, requireRole('penyedia', 'admin'), uploadImage.single('image'), updateJasa);
router.delete('/:id', requireAuth, requireRole('penyedia', 'admin'), deleteJasa);

export default router;
