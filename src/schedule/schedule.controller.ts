import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';

import { ScheduleService } from './schedule.service';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    username: string;
    role: string;
  };
}

@Controller('schedules')
export class ScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateScheduleDto,
  ) {
    // ownerId lấy từ JWT, không lấy từ dữ liệu client gửi lên.
    return this.scheduleService.create(dto, req.user.id);
  }

  @Get('week')
  async getWeek(@Query('date') date: string) {
    return this.scheduleService.getWeek(date);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateScheduleDto,
  ) {
    // Chỉ owner lấy từ JWT mới được cập nhật lịch.
    return this.scheduleService.update(id, dto, req.user.id);
  }
}
// import {
//   Body,
//   Controller,
//   Get,
//   Param,
//   Patch,
//   Post,
//   Query,
// } from '@nestjs/common';

// import { ScheduleService } from './schedule.service';
// import { CreateScheduleDto } from './dto/create-schedule.dto';
// import { UpdateScheduleDto } from './dto/update-schedule.dto';

// @Controller('schedules')
// export class ScheduleController {
//   constructor(private readonly scheduleService: ScheduleService) {}

//   @Post()
//   async create(@Body() dto: CreateScheduleDto) {
//     return this.scheduleService.create(dto);
//   }

//   @Get('week')
//   async getWeek(@Query('date') date: string) {
//     return this.scheduleService.getWeek(date);
//   }

//   @Patch(':id')
//   async update(@Param('id') id: string, @Body() dto: UpdateScheduleDto) {
//     return this.scheduleService.update(id, dto);
//   }
// }
