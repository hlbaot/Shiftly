import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AppLocale } from "@shiftly/shared";
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class CreateEmployeeDto {
  @ApiProperty({ example: "kim_minji" })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(60)
  username!: string;

  @ApiPropertyOptional({ example: "minji@shiftly.local" })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: "Kim Min-ji", description: "Defaults to the account username" })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: "010-1234-5678" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiProperty({ example: 12000, minimum: 1 })
  @IsInt()
  @Min(1)
  hourlyWage!: number;

  @ApiProperty({ example: "TempPass123!" })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(128)
  temporaryPassword!: string;

  @ApiPropertyOptional({ enum: AppLocale, default: AppLocale.EN })
  @IsOptional()
  @IsEnum(AppLocale)
  locale?: AppLocale;
}
