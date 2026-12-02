import httpStatus from 'http-status';
import mongoose from 'mongoose';
import QueryBuilder from '../../builder/QueryBuilder';
import AppError from '../../errors/AppError';
import { TImageFiles } from '../../interface/image.interface';
import { Comments } from '../comment/comment.model';
import { TUserResponse } from '../user/user.interface';
import { User } from '../user/user.model';
import { TCreatePost, TUpdatePost, TVoatingPayload } from './post.interface';
import { Post } from './post.model';
import { canSeePremium } from '../../utils/verification';

// author fields that are safe to show on public post endpoints (no email)
export const PUBLIC_AUTHOR_FIELDS =
  '_id name role profilePicture favouritePosts isVerified';

/*
requirements : 
1. Post create with multiple images
2. Post added in 2 side. posts collection & the postId must store in user myPosts array
*/
const createPost = async (
  dbUser: TUserResponse,
  payload: TCreatePost,
  imagesContainer: TImageFiles,
) => {
  const modifiedData: Record<string, unknown> = { ...payload };
  if (imagesContainer) {
    const { images } = imagesContainer;
    modifiedData.images = images.map((image) => image.path);
  }
  modifiedData.user = dbUser?._id.toString();
  console.log(modifiedData);
  const session = await mongoose.startSession();

  try {
    session.startTransaction();
    const uploadPost = await Post.create([modifiedData], {
      session,
      new: true,
    });
    const postId = uploadPost[0]._id;

    await User.findByIdAndUpdate(
      dbUser?._id,
      {
        $addToSet: { myPosts: postId },
      },
      {
        session,
        new: true,
      },
    );
    await session.commitTransaction();
    await session.endSession();
    return uploadPost[0];
  } catch (error) {
    console.log(error, 'error found in creating post');
    await session.abortTransaction();
    await session.endSession();
    throw new AppError(httpStatus.CONFLICT, 'Failed to upload the post');
  }
};
/*
Requirements: 
  
*/
const getAllPosts = async (
  query: Record<string, unknown>,
  viewer?: TUserResponse,
) => {
  const fieldsQuery = query?.fields as string | undefined;

  const shouldPopulate = !(
    fieldsQuery && fieldsQuery.includes('gallery_images')
  );
  // Premium posts (and their gallery images) are only listed for verified
  // members and admins. Everyone else never receives them, whatever they ask.
  const baseQuery = Post.find(
    canSeePremium(viewer) ? {} : { isPremium: { $ne: true } },
  );

  if (shouldPopulate) {
    baseQuery
      .populate({
        path: 'category',
        select: '-__v',
      })
      .populate({
        path: 'user',
        // public endpoint: never expose author emails
        select: PUBLIC_AUTHOR_FIELDS,
      });
  } else {
    query.fields = 'images';
  }
  const postQuery = new QueryBuilder(baseQuery, query)
    .search(['title', 'description'], 'upvote')
    .fields()
    .filter('upvote')
    .paginate()
    .sort();

  const result = await postQuery.modelQuery;
  const meta = await postQuery.countTotal();

  return {
    data: result,
    meta,
  };
};

export const PREMIUM_LOCKED_MESSAGE =
  'This is a premium post. Get verified to read it.';

const getSinglePost = async (postId: string, viewer?: TUserResponse) => {
  const result = await Post.findById(postId)
    .populate('category')
    .populate({ path: 'user', select: PUBLIC_AUTHOR_FIELDS });

  if (!result) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'This post is not found or deleted',
    );
  }
  // premium: only verified members, admins and the author may read it
  const authorId = (result.user as unknown as { _id?: unknown })?._id;
  const isAuthor =
    !!viewer && !!authorId && String(authorId) === String(viewer._id);
  if (result.isPremium && !isAuthor && !canSeePremium(viewer)) {
    throw new AppError(httpStatus.FORBIDDEN, PREMIUM_LOCKED_MESSAGE);
  }
  return result;
};

const updatePost = async (
  dbUser: TUserResponse,
  id: string,
  payload: TUpdatePost,
) => {
  const post = await Post.findById(id);
  if (!post) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'This post is not found or deleted',
    );
  }
  if (post?.user.toString() !== dbUser?._id.toString()) {
    throw new AppError(httpStatus.FORBIDDEN, "You can't edit someone else's post");
  }
  const result = await Post.findByIdAndUpdate(id, payload, { new: true });
  return result;
};

/*
1. Delete the post
2. Delete the comments on the corresponding post
3. Pop out the post id from the createdBy users myPosts
4. Pop out the post if from the favouritePosts of every users which has favourite it
*/
const deletePost = async (dbUser: TUserResponse, postId: string) => {
  const post = await Post.findById(postId);
  if (!post) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'This post is not found or deleted',
    );
  }
  if (
    dbUser.role === 'USER' &&
    post?.user.toString() !== dbUser?._id.toString()
  ) {
    throw new AppError(httpStatus.FORBIDDEN, "You can't delete someone else's post");
  }
  const session = await mongoose.startSession();

  try {
    session.startTransaction();
    await Post.findByIdAndDelete(postId, { session, new: true });
    await User.findByIdAndUpdate(
      post?.user,
      {
        $pull: { myPosts: post?._id },
      },
      { session, new: true },
    );
    await User.updateMany(
      {
        favouritePosts: post?._id,
      },
      {
        $pull: { favouritePosts: post?._id },
      },
      { session, new: true },
    );
    await Comments.deleteMany({ post: post?._id }, { session, new: true });
    await session.commitTransaction();
    await session.endSession();
    return 'Post deleted successfully';
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (error) {
    await session.abortTransaction();
    await session.endSession();
    throw new AppError(httpStatus.CONFLICT, 'Failed to delete the post');
  }
};

/*
1. Check post existency
2. User cannot vote itself
3. If User not vote this post add vote
4. Else user cannot revote or change vote
*/
const manageVoating = async (
  dbUser: TUserResponse,
  payload: TVoatingPayload,
) => {
  const { postId, value } = payload;
  const post = await Post.findById(postId);
  const requestUserId = dbUser?._id.toString();

  if (!post) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'The post may deleted. Please reload website',
    );
  }
  if (requestUserId === post?.user.toString()) {
    throw new AppError(httpStatus.BAD_REQUEST, 'You cannot upvote your post');
  }
  // the vote response contains the post, so premium rules apply here too
  if (post.isPremium && !canSeePremium(dbUser)) {
    throw new AppError(httpStatus.FORBIDDEN, PREMIUM_LOCKED_MESSAGE);
  }

  const isUserAlreadyVoteBefore = post.voatingUsers?.find(
    (item) => item.user.toString() === requestUserId,
  );

  if (isUserAlreadyVoteBefore) {
    const previousVoteOn =
      isUserAlreadyVoteBefore.value === 1 ? 'Upvote' : 'Downvote';
    throw new Error(
      `You have already ${previousVoteOn.toLowerCase()}d this post. Votes can't be changed.`,
    );
  }

  const result = await Post.findByIdAndUpdate(
    postId,
    {
      // add one to the counter (it used to overwrite it with 1 / -1)
      $inc: { [value === 1 ? 'upvote' : 'downvote']: 1 },
      $push: { voatingUsers: { user: dbUser?._id, value } },
    },
    { new: true },
  );
  return result;
};

/*
1. Previously selected hole remove from favourite posts
2. Na hole add to favourite posts
*/
const handleFavouritePost = async (
  dbUser: TUserResponse,
  postId: string,
  payload: 'add' | 'remove',
) => {
  const isFavourite = dbUser?.favouritePosts?.find(
    (postObjId) => postObjId.toString() === postId,
  );
  if (isFavourite && payload === 'add') {
    return 'Post already added in favourites';
  }
  const post = await Post.findById(postId);
  if (!post) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'This post is not found or deleted',
    );
  }

  if (payload === 'add') {
    await User.findByIdAndUpdate(
      dbUser?._id,
      {
        $push: { favouritePosts: postId },
      },
      { new: true },
    );
    return 'Post added successfully in favourites';
  } else {
    if (!isFavourite) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        'This post does not exist in your favourites',
      );
    } else {
      await User.findByIdAndUpdate(
        dbUser?._id,
        {
          $pull: { favouritePosts: postId },
        },
        { new: true },
      );
      return 'Post successfully removed from your favourites';
    }
  }
};

export const PostService = {
  createPost,
  getAllPosts,
  getSinglePost,
  updatePost,
  deletePost,
  manageVoating,
  handleFavouritePost,
};
