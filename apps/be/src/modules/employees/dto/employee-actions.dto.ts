import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { PaginationQueryDto } from "../../../common/dto/pagination-query.dto";

export class ListEmployeesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: "Search by username, full name, or email" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "Filter by active status" })
  @IsOptional()
  @Transform(({ value }) => (value === "true" ? true : value === "false" ? false : value))
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateEmployeeStatusDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  isActive!: boolean;

  @ApiPropertyOptional({ example: "Temporary leave / suspended until next month" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ResetEmployeePasswordDto {
  @ApiProperty({ example: "TempReset123!" })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(128)
  temporaryPassword!: string;
}

export class CreateWageRateDto {
  @ApiProperty({ example: 13000, minimum: 1 })
  @IsInt()
  @Min(1)
  hourlyWage!: number;

  @ApiPropertyOptional({ example: "2026-06-01T00:00:00.000Z" })
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @ApiPropertyOptional({ example: "Annual performance raise" })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  note?: string;
}
