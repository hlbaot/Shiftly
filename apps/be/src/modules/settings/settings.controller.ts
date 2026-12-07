import { Body, Controller, Get, Patch } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ACCESS_COOKIE_NAME } from "../../common/constants/auth-cookies";
import { UserRole } from "@shiftly/shared";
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
  @ApiOperation({ summary: "Get single-restaurant settings" })
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Patch()
  @ApiOperation({ summary: "Update single-restaurant settings (BO only)" })
  updateSettings(@Body() dto: UpdateSettingsDto) {
    return this.settingsService.updateSettings(dto);
  }
}
