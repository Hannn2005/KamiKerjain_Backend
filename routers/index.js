import { Router } from 'express';
import authRouter from './authRouter.js';
import jasaRouter from './jasaRouter.js';
import bookingRouter from './bookingRouter.js';
import chatRouter from './chatRouter.js';
import notificationRouter from './notificationRouter.js';
import uploadRouter from './uploadRouter.js';
import geminiRouter from "./geminiRouter.js"

const router = Router();

router.use('/auth', authRouter);
router.use('/jasa', jasaRouter);
router.use('/bookings', bookingRouter);
router.use('/chat', chatRouter);
router.use('/notifications', notificationRouter);
router.use('/upload', uploadRouter);
router.use('/ai', geminiRouter);

export default router;
