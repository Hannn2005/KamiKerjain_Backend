export function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Silakan login terlebih dahulu.',
    });
  }
  return next();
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
