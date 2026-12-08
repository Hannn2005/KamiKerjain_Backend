import { query } from '../configs/db.js';
import { uploadBufferToCloudinary } from '../configs/cloudinary.js';
import { env } from '../configs/env.js';

function mapJasa(row) {
  if (!row) return null;
  return {
    id: row.id,
    penyediaId: row.penyedia_id,
    penyediaName: row.penyedia_name,
    title: row.title,
    description: row.description,
    category: row.category,
    price: Number(row.price ?? 0),
    priceType: row.price_type,
    priceUnit: row.price_unit,
    options: Array.isArray(row.options) ? row.options : [],
    location: row.location,
    imageUrl: row.image_url,
    rating: Number(row.rating ?? 0),
    totalReviews: Number(row.total_reviews ?? 0),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

function parseOptions(rawOptions) {
  if (!rawOptions) return [];
  if (Array.isArray(rawOptions)) return rawOptions;
  if (typeof rawOptions === 'string') {
    try {
      const parsed = JSON.parse(rawOptions);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function getAllJasa(req, res, next) {
  try {
    const { q, category, penyediaId, includeInactive } = req.query;

    const conditions = [];
    const params = [];

    if (includeInactive !== 'true') {
      conditions.push('is_active = TRUE');
      conditions.push('penyedia_id NOT IN (SELECT id FROM public.users WHERE is_active = FALSE)');
    }

    if (category && category !== 'Semua') {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }
    if (penyediaId) {
      params.push(penyediaId);
      conditions.push(`penyedia_id = $${params.length}`);
    }
    if (q) {
      params.push(`%${q.trim()}%`);
      const idx = params.length;
      conditions.push(`(title ILIKE $${idx} OR description ILIKE $${idx} OR category ILIKE $${idx})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT * FROM public.jasa ${whereClause} ORDER BY created_at DESC`;

    const { rows } = await query(sql, params);

    return res.json({
      success: true,
      data: rows.map(mapJasa),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getJasaById(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query('SELECT * FROM public.jasa WHERE id = $1 LIMIT 1', [id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Jasa tidak ditemukan.' });
    }

    return res.json({ success: true, data: mapJasa(rows[0]) });
  } catch (err) {
    return next(err);
  }
}

export async function createJasa(req, res, next) {
  try {
    const {
      title,
      description,
      category,
      price,
      priceType = 'starting_from',
      priceUnit = '/ proyek',
      options,
      location,
      imageUrl,
    } = req.body;

    if (!title || !description || !category || price === undefined || !location) {
      return res.status(400).json({
        success: false,
        message: 'Title, description, category, price, dan location wajib diisi.',
      });
    }

    const { rows: provRows } = await query(
      'SELECT id, username, status FROM public.users WHERE id = $1 LIMIT 1',
      [req.session.userId]
    );

    const provider = provRows[0];
    if (!provider || provider.status !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Akun penyedia jasa belum disetujui oleh Admin.',
      });
    }

    let finalImageUrl = imageUrl || null;
    if (req.file) {
      const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
        folder: `${env.cloudinaryFolder}/jasa`,
        resourceType: 'image',
      });
      finalImageUrl = uploaded.secure_url;
    }

    const parsedOptions = parseOptions(options).map((opt, idx) => ({
      id: opt.id || `opt_${Date.now()}_${idx}`,
      title: opt.title,
      price: Number(opt.price ?? 0),
    }));

    const newId = `jasa_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const { rows: insertedRows } = await query(
      `INSERT INTO public.jasa (
        id, penyedia_id, penyedia_name, title, description, category,
        price, price_type, price_unit, options, location, image_url, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, TRUE)
      RETURNING *`,
      [
        newId,
        provider.id,
        provider.username,
        title.trim(),
        description.trim(),
        category.trim(),
        Number(price),
        priceType,
        priceUnit,
        JSON.stringify(parsedOptions),
        location.trim(),
        finalImageUrl,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Jasa berhasil ditambahkan.',
      data: mapJasa(insertedRows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateJasa(req, res, next) {
  try {
    const { id } = req.params;
    const { rows: existingRows } = await query(
      'SELECT * FROM public.jasa WHERE id = $1 LIMIT 1',
      [id]
    );

    const existing = existingRows[0];
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Jasa tidak ditemukan.' });
    }

    if (existing.penyedia_id !== req.session.userId && req.session.userRole !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Bukan pemilik jasa ini.' });
    }

    const setClauses = [];
    const params = [];
    const { title, description, category, price, priceType, priceUnit, options, location, isActive } = req.body;

    if (title !== undefined) {
      params.push(title.trim());
      setClauses.push(`title = $${params.length}`);
    }
    if (description !== undefined) {
      params.push(description.trim());
      setClauses.push(`description = $${params.length}`);
    }
    if (category !== undefined) {
      params.push(category.trim());
      setClauses.push(`category = $${params.length}`);
    }
    if (price !== undefined) {
      params.push(Number(price));
      setClauses.push(`price = $${params.length}`);
    }
    if (priceType !== undefined) {
      params.push(priceType);
      setClauses.push(`price_type = $${params.length}`);
    }
    if (priceUnit !== undefined) {
      params.push(priceUnit);
      setClauses.push(`price_unit = $${params.length}`);
    }
    if (location !== undefined) {
      params.push(location.trim());
      setClauses.push(`location = $${params.length}`);
    }
    if (isActive !== undefined) {
      params.push(isActive === true || isActive === 'true');
      setClauses.push(`is_active = $${params.length}`);
    }
    if (options !== undefined) {
      const normalizedOptions = parseOptions(options).map((opt, idx) => ({
        id: opt.id || `opt_${Date.now()}_${idx}`,
        title: opt.title,
        price: Number(opt.price ?? 0),
      }));
      params.push(JSON.stringify(normalizedOptions));
      setClauses.push(`options = $${params.length}::jsonb`);
    }

    if (req.file) {
      const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
        folder: `${env.cloudinaryFolder}/jasa`,
        resourceType: 'image',
      });
      params.push(uploaded.secure_url);
      setClauses.push(`image_url = $${params.length}`);
    }

    if (setClauses.length === 0) {
      return res.json({
        success: true,
        message: 'Tidak ada perubahan data.',
        data: mapJasa(existing),
      });
    }

    params.push(id);
    const { rows: updatedRows } = await query(
      `UPDATE public.jasa SET ${setClauses.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );

    return res.json({
      success: true,
      message: 'Jasa berhasil diperbarui.',
      data: mapJasa(updatedRows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteJasa(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query(
      'SELECT id, penyedia_id FROM public.jasa WHERE id = $1 LIMIT 1',
      [id]
    );

    const existing = rows[0];
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Jasa tidak ditemukan.' });
    }

    if (existing.penyedia_id !== req.session.userId && req.session.userRole !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Bukan pemilik jasa ini.' });
    }

    await query('DELETE FROM public.jasa WHERE id = $1', [id]);

    return res.json({ success: true, message: 'Jasa berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}
