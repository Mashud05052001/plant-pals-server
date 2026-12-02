// bcryptjs: pure-JS bcrypt (no native build step), so it works on any Node
// version Vercel uses. It reads/writes the same $2a$/$2b$ hashes as `bcrypt`.
import bcrypt from 'bcryptjs';
import config from '../config';

const createHashedPassword = async (password: string) => {
  const hashedPassword = await bcrypt.hash(
    password,
    Number(config.bcrypt_salt_rounds),
  );
  return hashedPassword;
};

const compareHashedPasswordWithPlainText = async (
  plainText: string,
  hashedPassword: string,
) => {
  const result = await bcrypt.compare(plainText, hashedPassword);
  return result;
};

export const bcryptHelper = {
  createHashedPassword,
  compareHashedPasswordWithPlainText,
};
