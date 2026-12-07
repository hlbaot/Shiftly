import { ApiPropertyOptional } from "@nestjs/swagger";
import { AppLocale } from "@shiftly/shared";
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: "Seoul Kitchen" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: "123 Gangnam-daero, Seoul" })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  address?: string;

  @ApiPropertyOptional({ example: "02-1234-5678" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional({ enum: AppLocale, example: AppLocale.KO })
  @IsOptional()
  @IsEnum(AppLocale)
  defaultLocale?: AppLocale;
}
