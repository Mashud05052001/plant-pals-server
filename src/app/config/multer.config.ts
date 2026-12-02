// This multer config is used if we used multer-storage-cloudinary for uploading files into cloudinary
import multer from 'multer';

import { CloudinaryStorage, Options } from 'multer-storage-cloudinary';
import { cloudinaryUpload } from './cloudinary.config';

const removeExtension = (filename: string) => {
  return filename.split('.').slice(0, -1).join('.').trim();
};

const storage = new CloudinaryStorage({
  cloudinary: cloudinaryUpload,
  params: {
    folder: 'PlantPals',
    public_id: (_req: Express.Request, file: Express.Multer.File) =>
      Math.random().toString(36).substring(2) +
      '-' +
      Date.now() +
      '-' +
      file.fieldname +
      '-' +
      removeExtension(file.originalname),
    // the library's typings drop `folder` with newer cloudinary versions; it works at runtime
  } as unknown as Options['params'],
});
export const multerUpload = multer({
  storage: storage,
});
