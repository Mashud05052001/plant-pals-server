import httpStatus from 'http-status';
import { TInitiatePayment, TPayment } from './payment.interface';
import { initiatePayment, verifyPayment } from './payment.utils';
import mongoose, { Types } from 'mongoose';
import path from 'path';
import fs from 'fs';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { Payment } from './payment.model';
import { User } from '../user/user.model';
import { nextVerificationEnd } from '../../utils/verification';
import config from '../../config';

const convertObjectId = (str: string) => new Types.ObjectId(str);

// Price of the monthly "verified" badge. Set on the server so a client
// cannot send a smaller totalAmount and still get verified.
export const VERIFICATION_FEE = 5;

// Unpaid checkouts older than this were abandoned (tab closed etc.)
const ABANDONED_AFTER_MS = 60 * 60 * 1000;

// Removes unpaid payment records nobody finished. Runs whenever a payment is
// started or an admin opens the payments list, so no scheduled job is needed.
const cleanupAbandonedPayments = () =>
  Payment.deleteMany({
    isPaid: false,
    createdAt: { $lt: new Date(Date.now() - ABANDONED_AFTER_MS) },
  });

const escapeHtml = (value: string) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Where to send visitors back to after cancelling (first FRONTEND_URL entry)
const frontendBaseUrl = () =>
  (config.frontend_url || 'https://plant-pals-client.vercel.app')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');

const createPayment = catchAsync(async (req, res) => {
  await cleanupAbandonedPayments();
  const payload = req?.body as TInitiatePayment;
  payload.totalAmount = VERIFICATION_FEE;
  const dbUser = req?.dbUser;
  const paymentData: TPayment = {
    user: convertObjectId(dbUser?._id.toString()),
    amount: VERIFICATION_FEE,
    userPhone: payload?.customerPhone,
    isPaid: false,
  };

  const paymentInfo = await Payment.create(paymentData);

  let result: string;
  try {
    result = await initiatePayment(
      req?.body,
      dbUser,
      paymentInfo?._id.toString(),
    );
  } catch (error) {
    // the gateway refused: don't leave an unpaid record behind
    await Payment.findByIdAndDelete(paymentInfo?._id);
    throw error;
  }

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Payment started successfully',
    data: result,
  });
});

const confirmationPayment = catchAsync(async (req, res) => {
  const paymentId = req?.query?.paymentId as string;
  const transactionId = req?.query?.transactionId as string;

  // Look up our own payment record instead of trusting ids from the URL
  const paymentRecord = Types.ObjectId.isValid(paymentId)
    ? await Payment.findById(paymentId)
    : null;
  const paymentVerification =
    paymentRecord && !paymentRecord.isPaid
      ? await verifyPayment(transactionId)
      : null;
  let message = '',
    description = '',
    className = '',
    icon = '';
  const confirmationHtmlFilePath = path.join(
    __dirname,
    '../../../../public/payment.html',
  );
  let templete = fs.readFileSync(confirmationHtmlFilePath, 'utf-8');

  if (paymentRecord && paymentVerification?.pay_status === 'Successful') {
    const userId = paymentRecord.user.toString();

    // renewing early adds a month to the current end date
    const payingUser = await User.findById(userId).select('verifiedValidity');
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      await Payment.findByIdAndUpdate(
        paymentId,
        { isPaid: true, transactionId: transactionId },
        { new: true },
      ).session(session);
      await User.findByIdAndUpdate(
        userId,
        {
          isVerified: true,
          verifiedValidity: nextVerificationEnd(payingUser?.verifiedValidity),
        },
        { new: true },
      ).session(session);

      await session.commitTransaction();
      await session.endSession();
      message = 'Successful';
      className = 'successfull';
      // transactionId comes from the URL: escape it before putting it in HTML
      description = `Thank you! You are now a verified member.<br>Transaction ID: ${escapeHtml(transactionId)}`;
      icon = '&#10003;';
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      await session.abortTransaction();
      await session.endSession();
      await Payment.findByIdAndDelete(paymentId);
      message = 'Failed';
      className = 'failed';
      description =
        'Unfortunately, your payment could not be processed. Please try again or contact support.';
      icon = '&#10060;';
    }
  } else {
    // never delete a payment that was already completed (e.g. a replayed link)
    if (paymentRecord && !paymentRecord.isPaid) {
      await Payment.findByIdAndDelete(paymentId);
    }
    message = 'Failed';
    className = 'failed';
    description =
      'Unfortunately, your payment could not be processed. Please try again or contact support.';
    icon = '&#10060;';
  }
  // fill every placeholder (each may appear more than once)
  const values: Record<string, string> = {
    status: message,
    dynamicClass: className,
    description,
    icon,
    returnUrl: `${frontendBaseUrl()}/profile`,
  };
  templete = templete.replace(/\{\{(\w+)\}\}/g, (match, key) =>
    key in values ? values[key] : match,
  );

  res.send(templete);
});

// AamarPay "Cancel": remove the unfinished record, then return to the profile
const paymentCancelled = catchAsync(async (req, res) => {
  const paymentId = req?.query?.paymentId as string;
  if (paymentId && Types.ObjectId.isValid(paymentId)) {
    // only unpaid records can be removed this way
    await Payment.deleteOne({ _id: paymentId, isPaid: false });
  }
  res.redirect(303, `${frontendBaseUrl()}/profile`);
});

const getAllPayments = catchAsync(async (req, res) => {
  await cleanupAbandonedPayments();
  const result = await Payment.find({ isPaid: true })
    .sort('-createdAt')
    .populate('user');
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'All payments retrieved successfully',
    data: result,
  });
});

export const PaymentService = {
  createPayment,
  confirmationPayment,
  paymentCancelled,
  getAllPayments,
};
