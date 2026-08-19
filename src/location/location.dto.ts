import { IsOptional, IsString } from 'class-validator';

export class CreateLocationDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  address?: string;
}

export class UpdateLocationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  address?: string;
}
