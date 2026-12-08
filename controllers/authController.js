import bcrypt from 'bcryptjs';
import { query } from '../configs/db.js';
import { uploadBufferToCloudinary } from '../configs/cloudinary.js';
import { env } from '../configs/env.js';

function sanitizeUser(row) {
  if (!row) return null;
  const { password_hash, ...safe } = row;
  return {
    id: safe.id,
    username: safe.username,
    email: safe.email,
    phone: safe.phone,
    role: safe.role,
    status: safe.status,
    isActive: safe.is_active !== false, 
    profileImage: safe.profile_image,
    address: safe.address,
    description: safe.description,
    category: safe.category,
    cvFileName: safe.cv_file_name,
    cvFileUrl: safe.cv_file_url,
    portfolioText: safe.portfolio_text,
    rejectionReason: safe.rejection_reason,
    rating: Number(safe.rating ?? 0),
    totalReviews: Number(safe.total_reviews ?? 0),
    createdAt: safe.created_at,
  };
}

export async function register(req, res, next) {
  try {
    const {
      username,
      email,
      password,
      phone,
      role = 'customer',
      category,
      portfolioText,
      cvFileName,
    } = req.body;

    if (!username || !email || !password || !phone) {
      return res.status(400).json({
        success: false,
        message: 'Username, email, password, dan phone wajib diisi.',
      });
    }

    const normalizedRole = role === 'penyedia' ? 'penyedia' : 'customer';
    const normalizedEmail = email.trim().toLowerCase();

    const { rows: existingRows } = await query(
      'SELECT id FROM public.users WHERE email = $1 LIMIT 1',
      [normalizedEmail]
    );

    if (existingRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar.',
      });
    }

    let uploadedCvUrl = null;
    let resolvedCvName = cvFileName || null;

    if (req.file) {
      resolvedCvName = resolvedCvName || req.file.originalname;
      const uploadRes = await uploadBufferToCloudinary(req.file.buffer, {
        folder: `${env.cloudinaryFolder}/cv`,
        resourceType: 'auto',
      });
      uploadedCvUrl = uploadRes.secure_url;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const newId = `usr_${Date.now()}`;
    const status = normalizedRole === 'penyedia' ? 'pending' : 'approved';

    const { rows: insertedRows } = await query(
      `INSERT INTO public.users (
        id, username, email, password_hash, phone, role, status,
        category, cv_file_name, cv_file_url, portfolio_text, description
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      [
        newId,
        username.trim(),
        normalizedEmail,
        passwordHash,
        phone.trim(),
        normalizedRole,
        status,
        normalizedRole === 'penyedia' ? category || null : null,
        normalizedRole === 'penyedia' ? resolvedCvName : null,
        normalizedRole === 'penyedia' ? uploadedCvUrl : null,
        normalizedRole === 'penyedia' ? portfolioText || null : null,
        normalizedRole === 'penyedia' ? portfolioText || null : null,
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        normalizedRole === 'penyedia'
          ? 'Registrasi penyedia jasa berhasil. Menunggu verifikasi Admin.'
          : 'Registrasi berhasil.',
      data: sanitizeUser(insertedRows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email dan password wajib diisi.',
      });
    }

    const { rows } = await query(
      'SELECT * FROM public.users WHERE email = $1 LIMIT 1',
      [email.trim().toLowerCase()]
    );

    const user = rows[0];
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    if (user.is_active === false) {
  return res.status(403).json({
    success: false,
    message: 'Akun Anda dinonaktifkan oleh admin. Hubungi admin untuk informasi lebih lanjut.',
  });
}

    req.session.userId = user.id;
    req.session.userRole = user.role;

    return res.json({
      success: true,
      message: 'Login berhasil.',
      data: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    if (!req.session) {
      return res.json({ success: true, message: 'Logout berhasil.' });
    }

    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie(env.sessionName);
      return res.json({ success: true, message: 'Logout berhasil.' });
    });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res, next) {
  try {
    const { rows } = await query(
      'SELECT * FROM public.users WHERE id = $1 LIMIT 1',
      [req.session.userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User tidak ditemukan.',
      });
    }

    return res.json({
      success: true,
      data: sanitizeUser(rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const userId = req.session.userId;
    const { username, phone, address, description, category, portfolioText } = req.body;

    const setClauses = [];
    const params = [];

    if (username !== undefined) {
      params.push(username.trim());
      setClauses.push(`username = $${params.length}`);
    }
    if (phone !== undefined) {
      params.push(phone.trim());
      setClauses.push(`phone = $${params.length}`);
    }
    if (address !== undefined) {
      params.push(address);
      setClauses.push(`address = $${params.length}`);
    }
    if (description !== undefined) {
      params.push(description);
      setClauses.push(`description = $${params.length}`);
    }
    if (category !== undefined) {
      params.push(category);
      setClauses.push(`category = $${params.length}`);
    }
    if (portfolioText !== undefined) {
      params.push(portfolioText);
      setClauses.push(`portfolio_text = $${params.length}`);
    }

    if (req.file) {
      const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
        folder: `${env.cloudinaryFolder}/profiles`,
        resourceType: 'image',
      });
      params.push(uploaded.secure_url);
      setClauses.push(`profile_image = $${params.length}`);
    }

    if (setClauses.length === 0) {
      const { rows } = await query('SELECT * FROM public.users WHERE id = $1', [userId]);
      return res.json({
        success: true,
        message: 'Tidak ada perubahan data.',
        data: sanitizeUser(rows[0]),
      });
    }

    params.push(userId);
    const { rows: updatedRows } = await query(
      `UPDATE public.users SET ${setClauses.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );

    return res.json({
      success: true,
      message: 'Profil berhasil diperbarui.',
      data: sanitizeUser(updatedRows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

// Admin endpoints
export async function getAllUsers(_req, res, next) {
  try {
    const { rows } = await query('SELECT * FROM public.users ORDER BY created_at DESC');
    return res.json({
      success: true,
      data: rows.map(sanitizeUser),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getProviders(req, res, next) {
  try {
    const { status } = req.query;
    const params = ['penyedia'];
    let sql = 'SELECT * FROM public.users WHERE role = $1';

    if (status) {
      params.push(status);
      sql += ` AND status = $${params.length}`;
    }

    sql += ' ORDER BY created_at DESC';
    const { rows } = await query(sql, params);

    return res.json({
      success: true,
      data: rows.map(sanitizeUser),
    });
  } catch (err) {
    return next(err);
  }
}

export async function approveProvider(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `UPDATE public.users
       SET status = 'approved', rejection_reason = NULL
       WHERE id = $1 AND role = 'penyedia'
       RETURNING *`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Penyedia jasa tidak ditemukan.' });
    }

    return res.json({
      success: true,
      message: 'Penyedia jasa disetujui.',
      data: sanitizeUser(rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function rejectProvider(req, res, next) {
  try {
    const { id } = req.params;
    const reason = req.body.reason || 'Dokumen CV / Portofolio belum memenuhi standar kualifikasi.';

    const { rows } = await query(
      `UPDATE public.users
       SET status = 'rejected', rejection_reason = $1
       WHERE id = $2 AND role = 'penyedia'
       RETURNING *`,
      [reason, id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Penyedia jasa tidak ditemukan.' });
    }

    return res.json({
      success: true,
      message: 'Penyedia jasa ditolak.',
      data: sanitizeUser(rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;

    if (id === req.session.userId) {
      return res.status(400).json({
        success: false,
        message: 'Tidak dapat menghapus akun sendiri yang sedang login.',
      });
    }

    const { rows } = await query(
      'SELECT id, role FROM public.users WHERE id = $1 LIMIT 1',
      [id]
    );

    const target = rows[0];
    if (!target) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    }
    if (target.role === 'admin') {
      return res.status(400).json({ success: false, message: 'Akun admin tidak dapat dihapus.' });
    }

    await query('DELETE FROM public.users WHERE id = $1', [id]);

    return res.json({ success: true, message: 'User berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}

export async function setUserActive(req, res, next) {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive harus true atau false.' });
    }
    if (id === req.session.userId) {
      return res.status(400).json({ success: false, message: 'Tidak dapat menonaktifkan akun sendiri.' });
    }

    const { rows: found } = await query('SELECT id, role FROM public.users WHERE id = $1 LIMIT 1', [id]);
    if (!found[0]) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    }
    if (found[0].role === 'admin') {
      return res.status(400).json({ success: false, message: 'Akun admin tidak dapat dinonaktifkan.' });
    }

    const { rows } = await query(
      'UPDATE public.users SET is_active = $1 WHERE id = $2 RETURNING *',
      [isActive, id]
    );

    return res.json({
      success: true,
      message: isActive ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.',
      data: sanitizeUser(rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}
