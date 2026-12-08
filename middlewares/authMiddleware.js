import { query } from '../configs/db.js';

export async function requireAuth(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Silakan login terlebih dahulu.',
      });
    }

    const { rows } = await query(
      'SELECT is_active FROM public.users WHERE id = $1 LIMIT 1',
      [req.session.userId]
    );

    if (!rows[0] || rows[0].is_active === false) {
      return req.session.destroy(() =>
        res.status(403).json({
          success: false,
          message: 'Akun Anda dinonaktifkan oleh admin.',
        })
      );
    }

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Silakan login terlebih dahulu.',
      });
    }

    const userRole = req.session.userRole;
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Anda tidak memiliki akses untuk tindakan ini.',
      });
    }

    return next();
  };
}
