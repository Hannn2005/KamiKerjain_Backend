import multer from 'multer';

const storage = multer.memoryStorage();

function imageFileFilter(_req, file, cb) {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Hanya file gambar (JPG, PNG, WEBP, dll.) yang diizinkan.'), false);
  }
}

function documentOrImageFilter(_req, file, cb) {
  const allowed = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Format berkas tidak didukung. Gunakan PDF, DOC/DOCX, atau gambar.'), false);
  }
}

export const uploadImage = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const uploadCvOrDoc = multer({
  storage,
  fileFilter: documentOrImageFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});
