import { uploadBufferToCloudinary } from '../configs/cloudinary.js';
import { env } from '../configs/env.js';

export async function uploadMedia(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'File not found.' });
    }

    const folderSuffix = req.query.folder ? `/${req.query.folder}` : '/media';
    const result = await uploadBufferToCloudinary(req.file.buffer, {
      folder: `${env.cloudinaryFolder}${folderSuffix}`,
      resourceType: 'auto',
    });

    return res.status(201).json({
      success: true,
      message: 'File berhasil diunggah ke Cloudinary.',
      data: {
        url: result.secure_url,
        publicId: result.public_id,
        format: result.format,
        bytes: result.bytes,
        originalName: req.file.originalname,
      },
    });
  } catch (err) {
    return next(err);
  }
}
