import { Router } from 'express';
import auth, { optionalAuth } from '../../middleware/auth';
import { multerUpload } from '../../config/multer.config';
import validateRequest from '../../middleware/validateRequest';
import { parseBody } from '../../middleware/bodyParser';
import { PostValidation } from './post.validation';
import validateImageFileRequest from '../../middleware/validateImageFileRequest';
import {
  IMAGE_MAX_IMAGE_COUNT,
  ImageFilesArrayValidationSchema,
} from '../../zod/image.validation';
import { PostController } from './post.scontroller';

const router = Router();

router.post(
  '/',
  auth(false, 'ADMIN', 'USER'),
  multerUpload.fields([{ name: 'images', maxCount: IMAGE_MAX_IMAGE_COUNT }]),
  validateImageFileRequest(ImageFilesArrayValidationSchema, false),
  parseBody,
  validateRequest(PostValidation.createPostValidationSchema),
  PostController.createPost,
);

// optionalAuth: logged-in verified members/admins also get premium posts
router.get('/', optionalAuth, PostController.getAllPosts);

router.get('/:id', optionalAuth, PostController.getSinglePost);

router.patch(
  '/:id',
  validateRequest(PostValidation.updatePostValidationSchema),
  auth(false, 'ADMIN', 'USER'),
  PostController.updatePost,
);

router.delete('/:id', auth(false, 'ADMIN', 'USER'), PostController.deletePost);

router.post(
  '/vote',
  validateRequest(PostValidation.voatingValidationSchema),
  auth(false, 'ADMIN', 'USER'),
  PostController.manageVoating,
);

router.post(
  '/favourite/:id',
  validateRequest(PostValidation.favouritePostValidationSchema),
  auth(false, 'ADMIN', 'USER'),
  PostController.handleFavouritePosts,
);

export const PostRoutes = router;
