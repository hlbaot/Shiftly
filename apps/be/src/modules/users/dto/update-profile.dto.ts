import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsEmail, IsOptional, IsString, MaxLength, ValidateIf } from "class-validator";

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: "010-1234-5678", maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: "staff@example.com", maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @ValidateIf((_, value: unknown) => typeof value === "string" && value.trim().length > 0)
  @IsEmail()
  email?: string;
}
