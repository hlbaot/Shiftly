import { ApiProperty } from "@nestjs/swagger";
import { AppLocale } from "@shiftly/shared";
import { IsEnum } from "class-validator";

export class UpdatePreferencesDto {
  @ApiProperty({ enum: AppLocale, example: AppLocale.KO })
  @IsEnum(AppLocale)
  locale!: AppLocale;
}
