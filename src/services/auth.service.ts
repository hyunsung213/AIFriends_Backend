import bcrypt from "bcrypt";
import { prisma } from "../config/database";
import { AppError } from "../middlewares/error.middleware";
import {
  addDays,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from "../utils/token";

const SALT_ROUNDS = 12;

export class AuthService {
  async register(input: { email: string; password: string; name: string }) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new AppError(409, "이미 가입된 이메일입니다.");
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        name: input.name,
        profile: {
          create: {
            speechStyle: "다정하게"
          }
        }
      },
      select: { id: true, email: true, name: true }
    });

    const tokens = await this.issueTokens(user);
    return { user, ...tokens };
  }

  async login(input: { email: string; password: string }) {
    const user = await prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
      select: { id: true, email: true, name: true, passwordHash: true }
    });

    if (!user) {
      throw new AppError(401, "이메일 또는 비밀번호가 올바르지 않습니다.");
    }

    const isValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!isValid) {
      throw new AppError(401, "이메일 또는 비밀번호가 올바르지 않습니다.");
    }

    const tokens = await this.issueTokens(user);
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return { user: safeUser, ...tokens };
  }

  async refresh(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken);
    const tokenHash = hashToken(refreshToken);
    const storedToken = await prisma.refreshToken.findFirst({
      where: {
        tokenHash,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() }
      },
      include: { user: { select: { id: true, email: true, name: true, deletedAt: true } } }
    });

    if (!storedToken || storedToken.user.deletedAt) {
      throw new AppError(401, "Refresh Token이 유효하지 않습니다.");
    }

    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() }
    });

    return this.issueTokens(storedToken.user);
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      await prisma.refreshToken.updateMany({
        where: { userId, tokenHash: hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() }
      });
      return;
    }

    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }

  private async issueTokens(user: { id: string; email: string }) {
    const payload = { sub: user.id, email: user.email };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: addDays(14)
      }
    });

    return { accessToken, refreshToken };
  }
}

export const authService = new AuthService();
