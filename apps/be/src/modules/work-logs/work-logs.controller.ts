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
import { UserRole } from "@shiftly/shared";
import { ACCESS_COOKIE_NAME } from "../../common/constants/auth-cookies";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { CreateWorkLogDto, WorkLogHourlyWageQueryDto } from "./dto/create-work-log.dto";
import {
  CalendarWorkLogsQueryDto,
  ListWorkLogsQueryDto,
  UpdateWorkLogDto,
} from "./dto/work-log-actions.dto";
import { WorkLogsService } from "./work-logs.service";

@ApiTags("Work Logs")
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@Controller("work-logs")
export class WorkLogsController {
  constructor(private readonly workLogsService: WorkLogsService) {}

  @Get()
  @ApiOperation({ summary: "List work logs (Manager sees branch; Employee sees own)" })
  listWorkLogs(@CurrentUser() actor: AuthenticatedUser, @Query() query: ListWorkLogsQueryDto) {
    return this.workLogsService.listWorkLogs(actor, query);
  }

  @Get("calendar")
  @ApiOperation({ summary: "Get work logs formatted for calendar view" })
  getCalendarWorkLogs(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: CalendarWorkLogsQueryDto,
  ) {
    return this.workLogsService.getCalendarWorkLogs(actor, query);
  }

  @Roles(UserRole.EMPLOYEE, UserRole.MANAGER)
  @Get("hourly-wage")
  @ApiOperation({ summary: "Get the employee's effective wage for a shift in Asia/Seoul" })
  getHourlyWage(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: WorkLogHourlyWageQueryDto,
  ) {
    return this.workLogsService.getHourlyWage(actor, query);
  }

  @Post()
  @ApiOperation({ summary: "Create manual work log with backend time and base-wage calculation" })
  createWorkLog(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateWorkLogDto) {
    return this.workLogsService.createWorkLog(actor, dto);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get single work log detail" })
  getWorkLog(@CurrentUser() actor: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.workLogsService.getWorkLogById(actor, id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update a work log" })
  updateWorkLog(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkLogDto,
  ) {
    return this.workLogsService.updateWorkLog(actor, id, dto);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete a work log" })
  deleteWorkLog(@CurrentUser() actor: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.workLogsService.deleteWorkLog(actor, id);
  }
}
