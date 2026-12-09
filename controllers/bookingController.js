import { query, withTransaction } from '../configs/db.js';
import { createNotification } from './notificationController.js';

function mapBooking(row) {
  if (!row) return null;
  return {
    id: row.id,
    jasaId: row.jasa_id,
    jasaTitle: row.jasa_title,
    customerId: row.customer_id,
    customerName: row.customer_name,
    penyediaId: row.penyedia_id,
    penyediaName: row.penyedia_name,
    price: Number(row.price ?? 0),
    basePrice: Number(row.base_price ?? 0),
    selectedOptions: Array.isArray(row.selected_options) ? row.selected_options : [],
    optionsTotalPrice: Number(row.options_total_price ?? 0),
    priceNote: row.price_note,
    status: row.status,
    notes: row.notes,
    reviewText: row.review_text,
    reviewRating: row.review_rating !== null ? Number(row.review_rating) : null,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
}

export async function createBooking(req, res, next) {
  try {
    const { jasaId, selectedOptions = [], notes, priceNote } = req.body;
    if (!jasaId) {
      return res.status(400).json({ success: false, message: 'jasaId wajib diisi.' });
    }

    const [jasaRes, custRes] = await Promise.all([
      query('SELECT * FROM public.jasa WHERE id = $1 LIMIT 1', [jasaId]),
      query('SELECT id, username FROM public.users WHERE id = $1 LIMIT 1', [req.session.userId]),
    ]);

    const jasa = jasaRes.rows[0];
    const customer = custRes.rows[0];

    if (!jasa || !jasa.is_active) {
      return res.status(404).json({ success: false, message: 'Jasa tidak ditemukan atau tidak aktif.' });
    }
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer tidak ditemukan.' });
    }

    const jasaOptions = Array.isArray(jasa.options) ? jasa.options : [];
    const chosenTitles = [];
    let optionsTotalPrice = 0;

    for (const sel of selectedOptions) {
      const titleToMatch = typeof sel === 'string' ? sel : sel?.title;
      const matched = jasaOptions.find((o) => o.title === titleToMatch || o.id === sel?.id);
      if (matched) {
        chosenTitles.push(matched.title);
        optionsTotalPrice += Number(matched.price ?? 0);
      }
    }

    const basePrice = Number(jasa.price ?? 0);
    const totalPrice = basePrice + optionsTotalPrice;
    const newId = `bkg_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    const { rows: insertedRows } = await query(
      `INSERT INTO public.bookings (
        id, jasa_id, jasa_title, customer_id, customer_name,
        penyedia_id, penyedia_name, price, base_price,
        selected_options, options_total_price, price_note, status, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, 'pending', $13)
      RETURNING *`,
      [
        newId,
        jasa.id,
        jasa.title,
        customer.id,
        customer.username,
        jasa.penyedia_id,
        jasa.penyedia_name,
        totalPrice,
        basePrice,
        JSON.stringify(chosenTitles),
        optionsTotalPrice,
        priceNote || null,
        notes || null,
      ]
    );

     await createNotification({
      userId: jasa.penyedia_id,
      title: 'Pesanan Baru',
      message: `${customer.username} memesan jasa "${jasa.title}".`,
      type: 'booking',
      referenceId: newId,
    });

    return res.status(201).json({
      success: true,
      message: 'Booking berhasil dibuat.',
      data: mapBooking(insertedRows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMyBookings(req, res, next) {
  try {
    const userId = req.session.userId;
    const role = req.query.role || req.session.userRole;

    let sql = 'SELECT * FROM public.bookings';
    const params = [];

    if (role === 'penyedia') {
      params.push(userId);
      sql += ' WHERE penyedia_id = $1';
    } else if (role === 'admin') {
      // admin dapat melihat semua booking
    } else {
      params.push(userId);
      sql += ' WHERE customer_id = $1';
    }

    sql += ' ORDER BY created_at DESC';
    const { rows } = await query(sql, params);

    return res.json({
      success: true,
      data: rows.map(mapBooking),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getBookingById(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query('SELECT * FROM public.bookings WHERE id = $1 LIMIT 1', [id]);
    const booking = rows[0];

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }

    const userId = req.session.userId;
    if (
      booking.customer_id !== userId &&
      booking.penyedia_id !== userId &&
      req.session.userRole !== 'admin'
    ) {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    return res.json({ success: true, data: mapBooking(booking) });
  } catch (err) {
    return next(err);
  }
}

export async function updateBookingStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowedStatuses = ['pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled'];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status booking tidak valid.' });
    }

    const { rows } = await query('SELECT * FROM public.bookings WHERE id = $1 LIMIT 1', [id]);
    const booking = rows[0];

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }

    const userId = req.session.userId;
    const isCustomer = booking.customer_id === userId;
    const isProvider = booking.penyedia_id === userId;
    const isAdmin = req.session.userRole === 'admin';

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    if (status === 'cancelled' && isCustomer && booking.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Pesanan hanya dapat dibatalkan saat status masih pending.',
      });
    }

    const completedAt = status === 'completed' ? new Date().toISOString() : booking.completed_at;
    const { rows: updatedRows } = await query(
      `UPDATE public.bookings
       SET status = $1, completed_at = $2
       WHERE id = $3
       RETURNING *`,
      [status, completedAt, id]
    );

    return res.json({
      success: true,
      message: 'Status booking diperbarui.',
      data: mapBooking(updatedRows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function addReview(req, res, next) {
  try {
    const { id } = req.params;
    const { rating, reviewText } = req.body;

    if (rating === undefined || Number(rating) < 1 || Number(rating) > 5) {
      return res.status(400).json({ success: false, message: 'Rating harus antara 1 sampai 5.' });
    }

    const updatedBooking = await withTransaction(async (client) => {
      const { rows } = await client.query(
        'SELECT * FROM public.bookings WHERE id = $1 LIMIT 1 FOR UPDATE',
        [id]
      );
      const booking = rows[0];

      if (!booking) {
        const err = new Error('Booking tidak ditemukan.');
        err.statusCode = 404;
        throw err;
      }

      if (booking.customer_id !== req.session.userId) {
        const err = new Error('Hanya customer pemesan yang bisa memberi review.');
        err.statusCode = 403;
        throw err;
      }

      if (booking.status !== 'completed') {
        const err = new Error('Review hanya bisa diberikan setelah pesanan selesai.');
        err.statusCode = 400;
        throw err;
      }

      const numericRating = Number(rating);
      const { rows: updRows } = await client.query(
        `UPDATE public.bookings
         SET review_rating = $1, review_text = $2
         WHERE id = $3
         RETURNING *`,
        [numericRating, reviewText || null, id]
      );

      // Hitung ulang rata-rata rating jasa di dalam transaksi yang sama
      const { rows: statsRows } = await client.query(
        `SELECT COUNT(*)::int AS total_reviews, COALESCE(AVG(review_rating), 0)::numeric(3,2) AS avg_rating
         FROM public.bookings
         WHERE jasa_id = $1 AND review_rating IS NOT NULL`,
        [booking.jasa_id]
      );

      await client.query(
        `UPDATE public.jasa
         SET rating = $1, total_reviews = $2
         WHERE id = $3`,
        [statsRows[0].avg_rating, statsRows[0].total_reviews, booking.jasa_id]
      );

      return updRows[0];
    });

    return res.json({
      success: true,
      message: 'Review berhasil disimpan.',
      data: mapBooking(updatedBooking),
    });
  } catch (err) {
    return next(err);
  }
}
