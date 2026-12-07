import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { APP_CURRENCY, APP_NAME, APP_TIMEZONE } from "@shiftly/shared";
import { Public } from "../../common/decorators/public.decorator";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  @Public()
  @Get()
  @ApiOperation({ summary: "Service health check" })
  getHealth() {
    return {
      status: "ok",
      service: APP_NAME,
      timezone: APP_TIMEZONE,
      currency: APP_CURRENCY,
    };
  }
}
