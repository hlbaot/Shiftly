import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import {
  CreateWageRateDto,
  ListEmployeesQueryDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeStatusDto,
} from "./dto/employee-actions.dto";
import { UpdateEmployeeDto } from "./dto/update-employee.dto";
import { EmployeesService } from "./employees.service";

@ApiTags("Employees")
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@Roles(UserRole.BUSINESS_OWNER)
@Controller("employees")
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @ApiOperation({ summary: "List employees (BO only)" })
  listEmployees(@Query() query: ListEmployeesQueryDto) {
    return this.employeesService.listEmployees(query);
  }

  @Post()
  @ApiOperation({ summary: "Create employee account with temporary password (BO only)" })
  createEmployee(@CurrentUser() owner: AuthenticatedUser, @Body() dto: CreateEmployeeDto) {
    return this.employeesService.createEmployee(owner.id, dto);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get employee details (BO only)" })
  getEmployee(@Param("id", ParseUUIDPipe) id: string) {
    return this.employeesService.getEmployeeById(id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update employee details (BO only)" })
  updateEmployee(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateEmployeeDto) {
    return this.employeesService.updateEmployee(id, dto);
  }

  @Patch(":id/status")
  @ApiOperation({ summary: "Activate or deactivate an employee account (BO only)" })
  updateStatus(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateEmployeeStatusDto) {
    return this.employeesService.updateStatus(id, dto);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Permanently delete an employee account (BO only)" })
  deleteEmployee(@Param("id", ParseUUIDPipe) id: string) {
    return this.employeesService.deleteEmployee(id);
  }

  @Post(":id/reset-password")
  @ApiOperation({ summary: "Reset employee password and revoke sessions (BO only)" })
  resetPassword(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ResetEmployeePasswordDto) {
    return this.employeesService.resetPassword(id, dto);
  }

  @Get(":id/wage-rates")
  @ApiOperation({ summary: "Get employee hourly wage-rate history (BO only)" })
  getWageRates(@Param("id", ParseUUIDPipe) id: string) {
    return this.employeesService.getWageRates(id);
  }

  @Post(":id/wage-rates")
  @ApiOperation({ summary: "Set or schedule a new hourly wage rate (BO only)" })
  addWageRate(
    @CurrentUser() owner: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CreateWageRateDto,
  ) {
    return this.employeesService.addWageRate(owner.id, id, dto);
  }
}
