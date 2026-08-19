import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ScheduleEntryDto } from './schedule-entry.dto';

export class UpdateScheduleDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsDateString()
  weekStart?: string;

  @IsOptional()
  @IsDateString()
  weekEnd?: string;

  @IsOptional()
  @IsString()
  visibility?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  /**
   * Gửi toàn bộ entries của tuần.
   */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScheduleEntryDto)
  entries!: ScheduleEntryDto[];

  @IsOptional()
  @IsArray()
  collaborators?: {
    userId: string;
    permission: string;
  }[];
}
