import { Body, Controller, Get, Patch } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ACCESS_COOKIE_NAME } from "../../common/constants/auth-cookies";
import { UserRole } from "@shiftly/shared";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { UpdateSettingsDto } from "./dto/update-settings.dto";
import { SettingsService } from "./settings.service";

@ApiTags("Settings")
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@Roles(UserRole.BUSINESS_OWNER)
@Controller("settings")
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: "Get branch settings for current BO" })
  getSettings(@CurrentUser() owner: AuthenticatedUser) {
    return this.settingsService.getSettings(owner.id);
  }

  @Patch()
  @ApiOperation({ summary: "Update branch settings (BO only)" })
  updateSettings(@CurrentUser() owner: AuthenticatedUser, @Body() dto: UpdateSettingsDto) {
    return this.settingsService.updateSettings(owner.id, dto);
  }
}
