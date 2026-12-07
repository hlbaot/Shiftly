import { Controller, Get, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ACCESS_COOKIE_NAME } from "../../common/constants/auth-cookies";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator";
import { PayrollSummaryQueryDto } from "./dto/payroll.dto";
import { PayrollService } from "./payroll.service";

@ApiTags("Payroll")
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@Controller("payroll")
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get("summary")
  @ApiOperation({ summary: "Get monthly payroll summary (Manager sees branch; Employee sees own)" })
  getSummary(@CurrentUser() actor: AuthenticatedUser, @Query() query: PayrollSummaryQueryDto) {
    return this.payrollService.getSummary(actor, query);
  }

  @Get("months")
  @ApiOperation({ summary: "Get automatic monthly payroll history from recorded work logs" })
  getMonthlyHistory(@CurrentUser() actor: AuthenticatedUser) {
    return this.payrollService.getMonthlyHistory(actor);
  }
}
