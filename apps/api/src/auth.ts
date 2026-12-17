import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
  Inject,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "./prisma.service";

export type Actor = { id: string; role: "ADMIN" | "EMPLOYEE" };
export const CurrentActor = createParamDecorator(
  (_d: unknown, ctx: ExecutionContext): Actor =>
    ctx.switchToHttp().getRequest().user,
);
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private jwt: JwtService,
    @Inject(PrismaService) private db: PrismaService,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: Actor;
    }>();
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException();
    try {
      const claims = await this.jwt.verifyAsync<{ sub: string; sv: number }>(
        token,
        { algorithms: ["HS256"] },
      );
      const user = await this.db.user.findUnique({ where: { id: claims.sub } });
      if (
        !user ||
        user.status !== "ACTIVE" ||
        user.sessionVersion !== claims.sv
      )
        throw new Error();
      req.user = { id: user.id, role: user.role };
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
