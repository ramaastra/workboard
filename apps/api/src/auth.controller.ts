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
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import {
  ApiErrorDto,
  LoginRequestDto,
  LoginResponseDto,
  OkDto,
  UserSummaryDto,
} from "./openapi.dto";
import { ApiStandardErrors } from "./openapi.decorators";

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(PrismaService) private db: PrismaService,
    @Inject(JwtService) private jwt: JwtService,
  ) {}
  @Post("login")
  @ApiOperation({ summary: "Sign in and return a short-lived JWT" })
  @ApiBody({ type: LoginRequestDto })
  @ApiCreatedResponse({
    type: LoginResponseDto,
    description: "JWT and safe user projection.",
  })
  @ApiBadRequestResponse({ type: ApiErrorDto })
  @ApiStandardErrors({ unauthorized: true, unprocessable: true })
  async login(@Body() body: { email?: string; password?: string }) {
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
  @UseGuards(AuthGuard)
  @Get("me")
  @ApiOperation({ summary: "Get the authenticated user's safe profile" })
  @ApiOkResponse({ type: UserSummaryDto })
  @ApiStandardErrors({ unauthorized: true })
  me(@CurrentActor() actor: Actor) {
    return this.db.user.findUnique({
      where: { id: actor.id },
      select: { id: true, name: true, email: true, role: true },
    });
  }
  @UseGuards(AuthGuard)
  @Post("logout")
  @ApiOperation({ summary: "Validate the authenticated logout request" })
  @ApiCreatedResponse({ type: OkDto })
  @ApiStandardErrors({ unauthorized: true })
  logout() {
    return { ok: true };
  }
}
