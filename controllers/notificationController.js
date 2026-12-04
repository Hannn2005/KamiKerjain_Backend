import { query } from '../configs/db.js';

function mapNotification(row) {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    message: row.message,
    type: row.type,
    referenceId: row.reference_id,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

export async function getNotifications(req, res, next) {
  try {
    const userId = req.session.userId;
    const { rows } = await query(
      `SELECT * FROM public.notifications
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );

    const mapped = rows.map(mapNotification);
    const unreadCount = mapped.filter((n) => !n.isRead).length;

    return res.json({
      success: true,
      unreadCount,
      data: mapped,
    });
  } catch (err) {
    return next(err);
  }
}

export async function markAsRead(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `UPDATE public.notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [id, req.session.userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Notifikasi tidak ditemukan.' });
    }

    return res.json({
      success: true,
      message: 'Notifikasi ditandai sudah dibaca.',
      data: mapNotification(rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}
