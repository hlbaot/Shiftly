import { ApiProperty, ApiPropertyOptional, PickType } from "@nestjs/swagger";
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";

export class CreateWorkLogDto {
  @ApiPropertyOptional({ description: "Employee UUID (BO only; employees always create for self)" })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiProperty({ example: "2026-05-15", description: "Asia/Seoul business date (YYYY-MM-DD)" })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  workDate!: string;

  @ApiProperty({ example: "15:30", description: "Start time in HH:mm (24h, Asia/Seoul)" })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime!: string;

  @ApiProperty({ example: "22:30", description: "End time in HH:mm (24h, Asia/Seoul)" })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime!: string;

  @ApiPropertyOptional({ example: 0, minimum: 0, maximum: 1439, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  unpaidBreakMinutes?: number;

  @ApiPropertyOptional({ example: "Dinner rush kitchen prep" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  employeeNote?: string;
}

export class WorkLogHourlyWageQueryDto extends PickType(CreateWorkLogDto, [
  "workDate",
  "startTime",
  "userId",
]) {}
