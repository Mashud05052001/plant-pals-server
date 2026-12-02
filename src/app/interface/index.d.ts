import { JwtPayload } from 'jsonwebtoken';
import { TUserResponse } from '../modules/user/user.interface';
import { TJwtPayload } from '../utils/jwtToken';

declare global {
  namespace Express {
    interface Request {
      user: JwtPayload & TJwtPayload;
      dbUser: TUserResponse;
    }
  }
}
