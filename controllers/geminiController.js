import { query } from '../configs/db.js';
import { generateGeminiReply } from '../configs/gemini.js';

const MAX_MESSAGE_LENGTH = 1000;
const HISTORY_CONTEXT_LIMIT = 8;
const JASA_CONTEXT_LIMIT = 12;

function mapAiChat(row) {
  return {
    id: row.id,
    userId: row.user_id,
    sender: row.sender,
    response: row.response,
    createdAt: row.created_at,
  };
}

function formatRupiah(value) {
  return `Rp${Number(value || 0).toLocaleString('id-ID')}`;
}

// Ambil jasa relevan (berdasarkan kata kunci) + jasa rating tertinggi sebagai konteks AI.
async function buildJasaContext(message) {
  const keywords = [
    ...new Set(
      message
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 3)
    ),
  ].slice(0, 6);

  let rows = [];

  if (keywords.length > 0) {
    const params = keywords.map((k) => `%${k}%`);
    const conditions = params.map(
      (_, i) => `(title ILIKE $${i + 1} OR description ILIKE $${i + 1} OR category ILIKE $${i + 1})`
    );
    const matched = await query(
      `SELECT * FROM public.jasa
       WHERE is_active = TRUE AND (${conditions.join(' OR ')})
       ORDER BY rating DESC, total_reviews DESC
       LIMIT ${JASA_CONTEXT_LIMIT}`,
      params
    );
    rows = matched.rows;
  }

  if (rows.length < 5) {
    const ids = rows.map((r) => r.id);
    const top = await query(
      `SELECT * FROM public.jasa
       WHERE is_active = TRUE AND NOT (id = ANY($1::text[]))
       ORDER BY rating DESC, total_reviews DESC
       LIMIT $2`,
      [ids, JASA_CONTEXT_LIMIT - rows.length]
    );
    rows = [...rows, ...top.rows];
  }

  return rows
    .map(
      (j) =>
        `- ${j.title} | kategori: ${j.category} | penyedia: ${j.penyedia_name} | harga: ${formatRupiah(j.price)} ${j.price_unit} | lokasi: ${j.location} | rating: ${Number(j.rating).toFixed(1)} (${j.total_reviews} ulasan) | deskripsi: ${String(j.description).slice(0, 150)}`
    )
    .join('\n');
}

export async function sendAiMessage(req, res, next) {
  try {
    const userId = req.session.userId;
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (!message) {
      return res.status(400).json({ success: false, message: 'message wajib diisi.' });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Pesan maksimal ${MAX_MESSAGE_LENGTH} karakter.`,
      });
    }

    // Riwayat terakhir (urut lama -> baru) agar AI paham konteks percakapan.
    const { rows: historyRows } = await query(
      `SELECT sender, response FROM (
         SELECT sender, response, created_at FROM public.ai_chats
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2
       ) t ORDER BY created_at ASC`,
      [userId, HISTORY_CONTEXT_LIMIT]
    );

    const jasaContext = await buildJasaContext(message);

    let reply;
    try {
      reply = await generateGeminiReply({ history: historyRows, message, jasaContext });
    } catch (aiErr) {
      console.error('[Gemini Error]:', aiErr);
      if (aiErr.statusCode) return next(aiErr);
      return res.status(502).json({
        success: false,
        message: 'Kami AI sedang tidak dapat merespons. Coba lagi sebentar lagi.',
      });
    }

    const id = `ai_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const { rows } = await query(
      `INSERT INTO public.ai_chats (id, user_id, sender, response)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, userId, message, reply]
    );

    return res.status(201).json({ success: true, data: mapAiChat(rows[0]) });
  } catch (err) {
    return next(err);
  }
}

export async function getAiHistory(req, res, next) {
  try {
    const userId = req.session.userId;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

    const { rows } = await query(
      `SELECT * FROM (
         SELECT * FROM public.ai_chats
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2
       ) t ORDER BY created_at ASC`,
      [userId, limit]
    );

    return res.json({ success: true, data: rows.map(mapAiChat) });
  } catch (err) {
    return next(err);
  }
}

export async function clearAiHistory(req, res, next) {
  try {
    await query('DELETE FROM public.ai_chats WHERE user_id = $1', [req.session.userId]);
    return res.json({ success: true, message: 'Riwayat chat AI berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}
