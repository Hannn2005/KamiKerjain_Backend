import { query, withTransaction } from '../configs/db.js';

function mapRoom(row) {
  return {
    id: row.id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    penyediaId: row.penyedia_id,
    penyediaName: row.penyedia_name,
    lastMessage: row.last_message,
    lastMessageTime: row.last_message_time,
    unreadCount: Number(row.unread_count ?? 0),
  };
}

function mapMessage(row) {
  return {
    id: row.id,
    chatRoomId: row.chat_room_id,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    message: row.message,
    timestamp: row.timestamp,
    isRead: Boolean(row.is_read),
  };
}

export async function getRooms(req, res, next) {
  try {
    const userId = req.session.userId;
    const { rows } = await query(
      `SELECT * FROM public.chat_rooms
       WHERE customer_id = $1 OR penyedia_id = $1
       ORDER BY last_message_time DESC NULLS LAST`,
      [userId]
    );

    return res.json({
      success: true,
      data: rows.map(mapRoom),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getOrCreateRoom(req, res, next) {
  try {
    const { penyediaId } = req.body;
    const customerId = req.session.userId;

    if (!penyediaId) {
      return res.status(400).json({ success: false, message: 'penyediaId wajib diisi.' });
    }

    const { rows: existingRows } = await query(
      `SELECT * FROM public.chat_rooms
       WHERE customer_id = $1 AND penyedia_id = $2
       LIMIT 1`,
      [customerId, penyediaId]
    );

    if (existingRows.length > 0) {
      return res.json({ success: true, data: mapRoom(existingRows[0]) });
    }

    const [custRes, provRes] = await Promise.all([
      query('SELECT id, username FROM public.users WHERE id = $1 LIMIT 1', [customerId]),
      query('SELECT id, username FROM public.users WHERE id = $1 LIMIT 1', [penyediaId]),
    ]);

    const cust = custRes.rows[0];
    const prov = provRes.rows[0];

    if (!cust || !prov) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    }

    const newRoomId = `room_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const { rows: insertedRows } = await query(
      `INSERT INTO public.chat_rooms (
        id, customer_id, customer_name, penyedia_id, penyedia_name, unread_count
      ) VALUES ($1, $2, $3, $4, $5, 0)
      ON CONFLICT (customer_id, penyedia_id) DO UPDATE SET customer_name = EXCLUDED.customer_name
      RETURNING *`,
      [newRoomId, cust.id, cust.username, prov.id, prov.username]
    );

    return res.status(201).json({ success: true, data: mapRoom(insertedRows[0]) });
  } catch (err) {
    return next(err);
  }
}

export async function getMessages(req, res, next) {
  try {
    const { roomId } = req.params;
    const { rows } = await query(
      `SELECT * FROM public.chat_messages
       WHERE chat_room_id = $1
       ORDER BY timestamp ASC`,
      [roomId]
    );

    return res.json({
      success: true,
      data: rows.map(mapMessage),
    });
  } catch (err) {
    return next(err);
  }
}

export async function sendMessage(req, res, next) {
  try {
    const { roomId } = req.params;
    const { receiverId, message } = req.body;
    const senderId = req.session.userId;

    if (!receiverId || !message) {
      return res.status(400).json({ success: false, message: 'receiverId dan message wajib diisi.' });
    }

    const insertedMsg = await withTransaction(async (client) => {
      const nowIso = new Date().toISOString();
      const newMsgId = `msg_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const trimmedMessage = message.trim();

      const { rows: msgRows } = await client.query(
        `INSERT INTO public.chat_messages (
          id, chat_room_id, sender_id, receiver_id, message, is_read, timestamp
        ) VALUES ($1, $2, $3, $4, $5, FALSE, $6)
        RETURNING *`,
        [newMsgId, roomId, senderId, receiverId, trimmedMessage, nowIso]
      );

      await client.query(
        `UPDATE public.chat_rooms
         SET last_message = $1,
             last_message_time = $2,
             unread_count = unread_count + 1
         WHERE id = $3`,
        [trimmedMessage, nowIso, roomId]
      );

      return msgRows[0];
    });

    return res.status(201).json({
      success: true,
      data: mapMessage(insertedMsg),
    });
  } catch (err) {
    return next(err);
  }
}
