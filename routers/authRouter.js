import { Router } from 'express';
import {
  register,
  login,
  logout,
  me,
  updateProfile,
  getAllUsers,
  getProviders,
  approveProvider,
  rejectProvider,
  deleteUser,
  setUserActive
} from '../controllers/authController.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';
import { uploadCvOrDoc, uploadImage } from '../middlewares/uploadMiddleware.js';

const router = Router();

router.post('/register', uploadCvOrDoc.single('cvFile'), register);
router.post('/login', login);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, me);
router.patch('/profile', requireAuth, uploadImage.single('profileImage'), updateProfile);


// Admin routes
router.get('/users', requireAuth, requireRole('admin'), getAllUsers);
router.get('/providers', requireAuth, requireRole('admin'), getProviders);
router.patch('/providers/:id/approve', requireAuth, requireRole('admin'), approveProvider);
router.patch('/providers/:id/reject', requireAuth, requireRole('admin'), rejectProvider);
router.delete('/users/:id', requireAuth, requireRole('admin'), deleteUser);
router.patch('/users/:id/active', requireAuth, requireRole('admin'), setUserActive);

export default router;
