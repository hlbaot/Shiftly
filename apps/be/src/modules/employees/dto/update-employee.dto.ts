import { ApiPropertyOptional } from "@nestjs/swagger";
import { AppLocale } from "@shiftly/shared";
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class UpdateEmployeeDto {
  @ApiPropertyOptional({ example: "minji@shiftly.local" })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: "Kim Min-ji" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: "010-1234-5678" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional({ enum: AppLocale })
  @IsOptional()
  @IsEnum(AppLocale)
  locale?: AppLocale;
}
