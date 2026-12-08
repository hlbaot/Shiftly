import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AppLocale } from "@shiftly/shared";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { PaginationQueryDto } from "../../../common/dto/pagination-query.dto";

export class OwnerDetailQueryDto {
  @ApiPropertyOptional({ example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number;
}

export class ListOwnersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: "Search by branch name, username, full name, or email" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "Filter by active status" })
  @IsOptional()
  @Transform(({ value }) => (value === "true" ? true : value === "false" ? false : value))
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: "Return only soft-deleted branch owners (trash)" })
  @IsOptional()
  @Transform(({ value }) => (value === "true" ? true : value === "false" ? false : value))
  @IsBoolean()
  deletedOnly?: boolean;
}

export class CreateOwnerDto {
  @ApiProperty({ example: "branch2_owner" })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(60)
  username!: string;

  @ApiPropertyOptional({ example: "owner2@shiftly.local" })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: "Park Ji-hoon" })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: "010-2222-3333" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiProperty({ example: "TempOwner123!" })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(128)
  temporaryPassword!: string;

  @ApiProperty({ example: "Chi nhánh 2 - Gangnam" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  branchName!: string;

  @ApiPropertyOptional({ example: "Seoul, Gangnam-gu" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  branchAddress?: string;

  @ApiPropertyOptional({ example: "02-1234-5678" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  branchPhone?: string;

  @ApiPropertyOptional({ enum: AppLocale, default: AppLocale.EN })
  @IsOptional()
  @IsEnum(AppLocale)
  locale?: AppLocale;
}

export class UpdateOwnerDto {
  @ApiPropertyOptional({ example: "Park Ji-hoon" })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: "owner2@shiftly.local" })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: "010-2222-3333" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional({ example: "Chi nhánh 2 - Gangnam" })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  branchName?: string;

  @ApiPropertyOptional({ example: "Seoul, Gangnam-gu" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  branchAddress?: string;

  @ApiPropertyOptional({ example: "02-1234-5678" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  branchPhone?: string;

  @ApiPropertyOptional({ enum: AppLocale })
  @IsOptional()
  @IsEnum(AppLocale)
  locale?: AppLocale;
}

export class UpdateOwnerStatusDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  isActive!: boolean;

  @ApiPropertyOptional({ example: "Branch temporarily closed" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ResetOwnerPasswordDto {
  @ApiProperty({ example: "TempReset123!" })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(128)
  temporaryPassword!: string;
}
