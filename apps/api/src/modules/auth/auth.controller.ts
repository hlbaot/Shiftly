import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  REFRESH_COOKIE_NAME,
} from "../../common/constants/auth-cookies";
import { AllowTempPassword } from "../../common/decorators/allow-temp-password.decorator";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { AuthOriginGuard } from "../../common/guards/auth-origin.guard";
import { CsrfGuard } from "../../common/guards/csrf.guard";
import { AuthService } from "./auth.service";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { LoginDto } from "./dto/login.dto";

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @UseGuards(AuthOriginGuard)
  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: "Authenticate with username and password" })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto);
    this.setSessionCookies(res, result, result.csrfToken);

    return { user: result.user };
  }

  @Public()
  @UseGuards(AuthOriginGuard)
  @Get("csrf")
  @ApiOperation({ summary: "Read the CSRF value for credentialed API requests" })
  getCsrf(@Req() req: Request) {
    const cookies = req.cookies as Record<string, string> | undefined;
    return { csrfToken: cookies?.[CSRF_COOKIE_NAME] ?? null };
  }

  @Public()
  @UseGuards(AuthOriginGuard, CsrfGuard)
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: "Rotate refresh token cookie and issue new access token" })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Headers(CSRF_HEADER_NAME) csrfToken: string,
  ) {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const rawRefresh = cookies?.[REFRESH_COOKIE_NAME];

    const result = await this.authService.refresh(rawRefresh);
    // Keep the CSRF token stable across rotations of this browser session.
    this.setSessionCookies(res, result, csrfToken);

    return { user: result.user };
  }

  @Public()
  @UseGuards(AuthOriginGuard, CsrfGuard)
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke refresh session and clear cookies" })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const rawRefresh = cookies?.[REFRESH_COOKIE_NAME];

    const result = await this.authService.logout(rawRefresh);
    this.clearSessionCookies(res);
    return result;
  }

  @AllowTempPassword()
  @Post("change-password")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiCookieAuth(ACCESS_COOKIE_NAME)
  @ApiOperation({ summary: "Change own password and clear temporary-password flag" })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.changePassword(user.id, dto);
    this.setSessionCookies(res, result, result.csrfToken);
    return { user: result.user };
  }

  @AllowTempPassword()
  @Get("me")
  @ApiCookieAuth(ACCESS_COOKIE_NAME)
  @ApiOperation({ summary: "Return currently authenticated user" })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  private setSessionCookies(
    res: Response,
    session: { accessToken: string; refreshToken: string; refreshExpiresAt: Date },
    csrfToken: string,
  ): void {
    res.cookie(
      ACCESS_COOKIE_NAME,
      session.accessToken,
      this.authService.getAccessCookieOptions(session.accessToken),
    );
    res.cookie(
      REFRESH_COOKIE_NAME,
      session.refreshToken,
      this.authService.getCookieOptions(true, "/api/v1/auth", session.refreshExpiresAt),
    );
    res.cookie(
      CSRF_COOKIE_NAME,
      csrfToken,
      this.authService.getCookieOptions(false, "/", session.refreshExpiresAt),
    );
  }

  private clearSessionCookies(res: Response): void {
    res.clearCookie(ACCESS_COOKIE_NAME, this.authService.getCookieOptions(true, "/api/v1"));
    res.clearCookie(REFRESH_COOKIE_NAME, this.authService.getCookieOptions(true, "/api/v1/auth"));
    res.clearCookie(CSRF_COOKIE_NAME, this.authService.getCookieOptions(false, "/"));
  }
}
