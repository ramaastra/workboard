import {
  Body,
  Controller,
  Get,
  Post,
  UnauthorizedException,
  UseGuards,
  Inject,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import { AuthGuard, CurrentActor, Actor } from "./auth";
import { PrismaService } from "./prisma.service";

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(PrismaService) private db: PrismaService,
    @Inject(JwtService) private jwt: JwtService,
  ) {}
  @Post("login") async login(
    @Body() body: { email?: string; password?: string },
  ) {
    if (!body.email || !body.password) throw new UnauthorizedException();
    const user = await this.db.user.findUnique({
      where: { email: body.email.trim().toLowerCase() },
    });
    if (
      !user ||
      user.status !== "ACTIVE" ||
      !user.passwordHash ||
      !(await argon2.verify(user.passwordHash, body.password))
    )
      throw new UnauthorizedException("Invalid email or password");
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, sv: user.sessionVersion },
      { expiresIn: "2h", algorithm: "HS256" },
    );
    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }
  @UseGuards(AuthGuard) @Get("me") me(@CurrentActor() actor: Actor) {
    return this.db.user.findUnique({
      where: { id: actor.id },
      select: { id: true, name: true, email: true, role: true },
    });
  }
  @UseGuards(AuthGuard) @Post("logout") logout() {
    return { ok: true };
  }
}
