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
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@shiftly/shared";
import { Roles } from "../../common/decorators/roles.decorator";
import { AdminService } from "./admin.service";
import {
  CreateOwnerDto,
  ListOwnersQueryDto,
  OwnerDetailQueryDto,
  ResetOwnerPasswordDto,
  UpdateOwnerDto,
  UpdateOwnerStatusDto,
} from "./dto/admin-owner.dto";

@ApiTags("Admin")
@ApiBearerAuth()
@Roles(UserRole.SUPER_ADMIN)
@Controller("admin")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("summary")
  @ApiOperation({ summary: "Get system-wide branch and employee summary counts (Super Admin)" })
  getSummary() {
    return this.adminService.getSummary();
  }

  @Get("owners")
  @ApiOperation({ summary: "List branch manager accounts with pagination and search" })
  listOwners(@Query() query: ListOwnersQueryDto) {
    return this.adminService.listOwners(query);
  }

  @Get("owners/:id")
  @ApiOperation({
    summary: "Get branch detail including manager info, employees, hourly wages, and worked hours",
  })
  getOwnerDetail(@Param("id", ParseUUIDPipe) id: string, @Query() query: OwnerDetailQueryDto) {
    return this.adminService.getOwnerDetail(id, query);
  }

  @Post("owners")
  @ApiOperation({ summary: "Create a new branch owner (BO) account and branch profile" })
  createOwner(@Body() dto: CreateOwnerDto) {
    return this.adminService.createOwner(dto);
  }

  @Patch("owners/:id")
  @ApiOperation({ summary: "Update branch owner profile and branch details" })
  updateOwner(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateOwnerDto) {
    return this.adminService.updateOwner(id, dto);
  }

  @Patch("owners/:id/status")
  @ApiOperation({ summary: "Activate or deactivate a branch owner account" })
  updateOwnerStatus(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateOwnerStatusDto) {
    return this.adminService.updateOwnerStatus(id, dto);
  }

  @Post("owners/:id/reset-password")
  @ApiOperation({ summary: "Reset a branch owner temporary password" })
  resetOwnerPassword(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ResetOwnerPasswordDto) {
    return this.adminService.resetOwnerPassword(id, dto);
  }

  @Delete("owners/:id")
  @ApiOperation({ summary: "Soft-delete a suspended branch manager and owned employees" })
  deleteOwner(@Param("id", ParseUUIDPipe) id: string) {
    return this.adminService.deleteOwner(id);
  }

  @Post("owners/:id/restore")
  @ApiOperation({ summary: "Restore a soft-deleted branch manager and its employees" })
  restoreOwner(@Param("id", ParseUUIDPipe) id: string) {
    return this.adminService.restoreOwner(id);
  }
}
