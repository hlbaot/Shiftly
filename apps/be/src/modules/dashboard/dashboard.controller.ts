import { Controller, Get, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ACCESS_COOKIE_NAME } from "../../common/constants/auth-cookies";
import { UserRole } from "@shiftly/shared";
import { Roles } from "../../common/decorators/roles.decorator";
import { DashboardStatisticsQueryDto } from "./dto/dashboard.dto";
import { DashboardService } from "./dashboard.service";

@ApiTags("Dashboard")
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@Roles(UserRole.BUSINESS_OWNER)
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get("summary")
  @ApiOperation({ summary: "Get BO dashboard KPIs (BO only)" })
  getSummary() {
    return this.dashboardService.getSummary();
  }

  @Get("statistics")
  @ApiOperation({ summary: "Get BO monthly working-hour & payroll trends (BO only)" })
  getStatistics(@Query() query: DashboardStatisticsQueryDto) {
    return this.dashboardService.getStatistics(query);
  }
}
