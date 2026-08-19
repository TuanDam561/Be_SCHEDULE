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

export class CreateScheduleDto {
  @IsString()
  title!: string;

  /**
   * Phải là ngày thứ 2.
   * Ví dụ:
   * 2026-08-17
   */
  @IsDateString()
  weekStart!: string;

  /**
   * Phải là Chủ nhật của cùng tuần.
   * Ví dụ:
   * 2026-08-23
   */
  @IsDateString()
  weekEnd!: string;

  @IsString()
  visibility!: string;

  @IsUUID()
  ownerId!: string;

  /**
   * Toàn bộ lịch từ thứ 2 -> Chủ nhật.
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
