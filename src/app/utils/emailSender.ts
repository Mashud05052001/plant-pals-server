import nodemailer from 'nodemailer';
import config from '../config';
import httpStatus from 'http-status';
import AppError from '../errors/AppError';

const sendEmail = async (
  to: string,
  html: string,
  priority: 'high' | 'low' | 'normal' = 'normal',
  replyTo: string = 'plantpals@support.com',
  subject: string = 'User password change mail',
) => {
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    // port 587 uses STARTTLS, so `secure` must be false (true is only for port 465)
    secure: false,
    auth: {
      user: config.sender_email,
      pass: config.sender_app_password,
    },
  });

  try {
    const info = await transporter.sendMail({
      from: `Plant-Pals ${config.sender_email}`,
      to,
      subject,
      // plain-text fallback for mail apps that don't show HTML
      text: subject,
      priority,
      replyTo,
      html,
    });
    console.log('Message sent: %s', info.messageId);
  } catch (error) {
    console.log('Error catch in sending email! ', error);
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      (error as Error)?.message,
    );
  }
};

export const EmailHelper = {
  sendEmail,
};
