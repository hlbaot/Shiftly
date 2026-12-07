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
  listEmployees(
    @CurrentUser() owner: AuthenticatedUser,
    @Query() query: ListEmployeesQueryDto,
  ) {
    return this.employeesService.listEmployees(owner.id, query);
  }

  @Post()
  @ApiOperation({ summary: "Create employee account with temporary password (BO only)" })
  createEmployee(@CurrentUser() owner: AuthenticatedUser, @Body() dto: CreateEmployeeDto) {
    return this.employeesService.createEmployee(owner.id, dto);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get employee details (BO only)" })
  getEmployee(
    @CurrentUser() owner: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.employeesService.getEmployeeById(id, owner.id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update employee details (BO only)" })
  updateEmployee(
    @CurrentUser() owner: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.employeesService.updateEmployee(id, dto, owner.id);
  }

  @Patch(":id/status")
  @ApiOperation({ summary: "Activate or deactivate an employee account (BO only)" })
  updateStatus(
    @CurrentUser() owner: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeStatusDto,
  ) {
    return this.employeesService.updateStatus(id, dto, owner.id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Permanently delete an employee account (BO only)" })
  deleteEmployee(
    @CurrentUser() owner: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.employeesService.deleteEmployee(id, owner.id);
  }

  @Post(":id/reset-password")
  @ApiOperation({ summary: "Reset employee password and revoke sessions (BO only)" })
  resetPassword(
    @CurrentUser() owner: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ResetEmployeePasswordDto,
  ) {
    return this.employeesService.resetPassword(id, dto, owner.id);
  }

  @Get(":id/wage-rates")
  @ApiOperation({ summary: "Get employee hourly wage-rate history (BO only)" })
  getWageRates(
    @CurrentUser() owner: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.employeesService.getWageRates(id, owner.id);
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
