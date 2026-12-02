import httpStatus from 'http-status';
import AppError from '../../errors/AppError';
import { TCategory } from './category.interface';
import { Category } from './category.model';
import { capitalizeEveryWord } from '../../utils';
import { Post } from '../post/post.model';

// Exact, case-insensitive name match ("Art" must not match "Art & Creativity")
const findByExactName = (name: string, excludeId?: string) => {
  const escaped = String(name)
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Category.findOne({
    name: new RegExp(`^${escaped}$`, 'i'),
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });
};

const createCategory = async (payload: TCategory) => {
  const name = payload?.name?.trim();
  if (!name) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Category name is required');
  }
  if (await findByExactName(name)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `The "${name}" category already exists`,
    );
  }

  const modifiedName = capitalizeEveryWord(name);

  const result = await Category.create({
    name: modifiedName,
  });
  return result;
};

const getAllCategories = async () => {
  const result = await Category.find().select('name');
  return result;
};

const updateCategory = async (id: string, payload: TCategory) => {
  const prevCategory = await Category.findById(id);
  if (!prevCategory) {
    throw new AppError(httpStatus.NOT_FOUND, 'This category is not found');
  }
  const newName = payload?.name?.trim();
  if (!newName) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Category name is required');
  }
  if (prevCategory.name.toLowerCase() === newName.toLowerCase()) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'The new name is the same as the current name',
    );
  }
  if (await findByExactName(newName, id)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `The "${newName}" category already exists`,
    );
  }
  const result = await Category.findByIdAndUpdate(
    id,
    {
      name: capitalizeEveryWord(newName),
    },
    { new: true },
  );
  return result;
};

const deleteCategory = async (id: string) => {
  const category = await Category.findById(id);
  if (!category) {
    throw new AppError(httpStatus.NOT_FOUND, 'Category not found');
  }
  // never leave posts pointing at a category that no longer exists
  const postsUsingIt = await Post.countDocuments({ category: id });
  if (postsUsingIt > 0) {
    throw new AppError(
      httpStatus.CONFLICT,
      `"${category.name}" is used by ${postsUsingIt} post${postsUsingIt === 1 ? '' : 's'}. Move or delete ${postsUsingIt === 1 ? 'that post' : 'those posts'} first, or rename the category instead.`,
    );
  }
  await Category.findByIdAndDelete(id);
  return 'Category deleted successfully';
};

const deleteAllCategories = async () => {
  const postsWithCategory = await Post.countDocuments({
    category: { $exists: true, $ne: null },
  });
  if (postsWithCategory > 0) {
    throw new AppError(
      httpStatus.CONFLICT,
      `${postsWithCategory} posts still use categories. Categories in use cannot be deleted.`,
    );
  }
  await Category.deleteMany({});
  return 'All categories deleted successfully';
};

export const CategoryService = {
  createCategory,
  getAllCategories,
  updateCategory,
  deleteCategory,
  deleteAllCategories,
};
