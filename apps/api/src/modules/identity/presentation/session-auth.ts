import { createParamDecorator, ForbiddenException, Inject, Injectable, SetMetadata, UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { Role, SessionUser } from "@eduflow/contracts";
import type { Request } from "express";
import { z } from "zod";
import { IdentityService } from "../application/identity.service";

const claimsSchema = z.object({ sub: z.uuid(), sid: z.uuid() });
const ROLES = Symbol("roles");
type AuthenticatedRequest = Request & { sessionUser: SessionUser };

export const RequireRoles = (...roles: Role[]) => SetMetadata(ROLES, roles);
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  context.switchToHttp().getRequest<AuthenticatedRequest>().sessionUser);

export function readCookie(request: Request, name: string) {
  const cookie = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return cookie?.slice(name.length + 1);
}

@Injectable()
export class SessionAuth {
  constructor(
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(IdentityService) private readonly identity: IdentityService,
  ) {}

  async claims(request: Request) {
    const access = readCookie(request, "ef_session");
    if (!access) return null;
    try {
      const data: unknown = await this.jwt.verifyAsync(access, { algorithms: ["HS256"], issuer: "eduflow-api", audience: "eduflow-web" });
      const result = claimsSchema.safeParse(data);
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  }

  async user(request: Request) {
    const claims = await this.claims(request);
    if (!claims) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS", message: "Sessão expirada." });
    return this.identity.currentUser(claims.sid, claims.sub);
  }
}

@Injectable()
export class SessionGuard {
  constructor(
    @Inject(SessionAuth) private readonly auth: SessionAuth,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.auth.user(request);
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, [context.getHandler(), context.getClass()]);
    if (roles && !roles.includes(user.role)) {
      throw new ForbiddenException({ code: "FORBIDDEN", message: "Seu perfil não permite esta operação." });
    }
    request.sessionUser = user;
    return true;
  }
}
