import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { PayrollItemPaymentStatus } from "@shiftly/shared";
import { Type } from "class-transformer";
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from "class-validator";
import { PaginationQueryDto } from "../../../common/dto/pagination-query.dto";

export class PayrollSummaryQueryDto {
  @ApiPropertyOptional({ description: "Filter the business owner's summary by employee UUID" })
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiPropertyOptional({ example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2020)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number;
}

export class ListPayrollQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2020)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number;

  @ApiPropertyOptional({ description: "Filter by employee UUID (BO only)" })
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiPropertyOptional({ enum: PayrollItemPaymentStatus })
  @IsOptional()
  @IsEnum(PayrollItemPaymentStatus)
  paymentStatus?: PayrollItemPaymentStatus;
}

export class FinalizePayrollDto {
  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  year!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @ApiPropertyOptional({ description: "Optional employee UUID to finalize only that employee" })
  @IsOptional()
  @IsUUID()
  employeeId?: string;
}

export class MarkPayrollPaidDto {
  @ApiPropertyOptional({ example: "Transferred via Shinhan Bank batch #2026-06-05" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  paymentNote?: string;
}
