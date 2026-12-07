import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ACCESS_COOKIE_NAME } from "../../common/constants/auth-cookies";
import { UserRole } from "@shiftly/shared";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import {
  FinalizePayrollDto,
  ListPayrollQueryDto,
  MarkPayrollPaidDto,
  PayrollSummaryQueryDto,
} from "./dto/payroll.dto";
import { PayrollService } from "./payroll.service";

@ApiTags("Payroll")
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@Controller("payroll")
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get("summary")
  @ApiOperation({ summary: "Get monthly payroll summary (BO sees all; Employee sees own)" })
  getSummary(@CurrentUser() actor: AuthenticatedUser, @Query() query: PayrollSummaryQueryDto) {
    return this.payrollService.getSummary(actor, query);
  }

  @Get()
  @ApiOperation({ summary: "List payroll records (BO sees all; Employee sees own)" })
  listPayrolls(@CurrentUser() actor: AuthenticatedUser, @Query() query: ListPayrollQueryDto) {
    return this.payrollService.listPayrolls(actor, query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get individual payroll detail" })
  getPayroll(@CurrentUser() actor: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.payrollService.getPayrollById(actor, id);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Post("finalize")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Atomically and idempotently finalize a monthly payroll (BO only)" })
  finalizePayroll(@CurrentUser() actor: AuthenticatedUser, @Body() dto: FinalizePayrollDto) {
    return this.payrollService.finalizePayroll(actor.id, dto);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Post(":id/mark-paid")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark a finalized employee payroll record as paid (BO only)" })
  markPaid(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MarkPayrollPaidDto,
  ) {
    return this.payrollService.markPaid(actor.id, id, dto);
  }
}
