import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';

export class ScheduleEntryDto {
  @IsString()
  date!: string;

  @IsString()
  session!: string;

  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  chairIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  participantIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  preparationDepartmentIds?: string[];
}
