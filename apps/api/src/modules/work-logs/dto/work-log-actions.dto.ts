import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { WorkLogStatus } from "@shiftly/shared";
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { PaginationQueryDto } from "../../../common/dto/pagination-query.dto";

export class UpdateWorkLogDto {
  @ApiPropertyOptional({ example: "2026-05-15" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  workDate?: string;

  @ApiPropertyOptional({ example: "15:30" })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime?: string;

  @ApiPropertyOptional({ example: "22:30" })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime?: string;

  @ApiPropertyOptional({ example: 30, minimum: 0, maximum: 1439 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  unpaidBreakMinutes?: number;

  @ApiPropertyOptional({ example: "Updated shift note" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  employeeNote?: string;
}

export enum WorkLogReviewDecision {
  APPROVE = "APPROVE",
  REQUEST_CORRECTION = "REQUEST_CORRECTION",
  CORRECT = "CORRECT",
}

export class ReviewWorkLogDto {
  @ApiProperty({ enum: WorkLogReviewDecision })
  @IsEnum(WorkLogReviewDecision)
  decision!: WorkLogReviewDecision;

  @ApiPropertyOptional({ example: "2026-05-15" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  workDate?: string;

  @ApiPropertyOptional({ example: "15:30" })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime?: string;

  @ApiPropertyOptional({ example: "22:30" })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime?: string;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  unpaidBreakMinutes?: number;

  @ApiPropertyOptional({ example: "Adjusted break to 30m per kitchen log" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reviewerNote?: string;
}

export class ListWorkLogsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: "Filter by employee UUID (BO only)" })
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiPropertyOptional({ example: "2026-05-01" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: "2026-05-31" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional({ enum: WorkLogStatus })
  @IsOptional()
  @IsEnum(WorkLogStatus)
  status?: WorkLogStatus;
}

export class CalendarWorkLogsQueryDto {
  @ApiProperty({ example: "2026-05-01" })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from!: string;

  @ApiProperty({ example: "2026-05-31" })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to!: string;

  @ApiPropertyOptional({ description: "Filter by employee UUID (BO only)" })
  @IsOptional()
  @IsUUID()
  employeeId?: string;
}
