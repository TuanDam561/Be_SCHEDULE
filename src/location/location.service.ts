import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateLocationDto, UpdateLocationDto } from './location.dto';

@Injectable()
export class LocationService {
  constructor(private readonly prisma: PrismaService) {}

  // =========================
  // GET ALL
  // =========================

  async findAll() {
    const locations = await this.prisma.location.findMany({
      orderBy: {
        name: 'asc',
      },
    });

    if (locations.length === 0) {
      return {
        message: 'Không có địa điểm',
        data: [],
      };
    }

    return {
      message: 'Lấy danh sách địa điểm thành công',
      data: locations,
    };
  }

  // =========================
  // GET ONE
  // =========================

  async findOne(id: string) {
    const location = await this.prisma.location.findUnique({
      where: {
        id,
      },
    });

    if (!location) {
      throw new NotFoundException('Không tìm thấy địa điểm');
    }

    return {
      message: 'Lấy địa điểm thành công',
      data: location,
    };
  }

  // =========================
  // CREATE
  // =========================

  async create(dto: CreateLocationDto) {
    if (!dto.name.trim()) {
      throw new BadRequestException('Tên địa điểm không được để trống');
    }

    const location = await this.prisma.location.create({
      data: {
        name: dto.name.trim(),

        address: dto.address?.trim() || null,
      },
    });

    return {
      message: 'Thêm địa điểm thành công',
      data: location,
    };
  }

  // =========================
  // UPDATE
  // =========================

  async update(id: string, dto: UpdateLocationDto) {
    const existing = await this.prisma.location.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy địa điểm');
    }

    if (dto.name !== undefined && !dto.name.trim()) {
      throw new BadRequestException('Tên địa điểm không được để trống');
    }

    const location = await this.prisma.location.update({
      where: {
        id,
      },

      data: {
        ...(dto.name !== undefined && {
          name: dto.name.trim(),
        }),

        ...(dto.address !== undefined && {
          address: dto.address.trim() || null,
        }),
      },
    });

    return {
      message: 'Cập nhật địa điểm thành công',
      data: location,
    };
  }

  // =========================
  // DELETE
  // =========================

  async remove(id: string) {
    const existing = await this.prisma.location.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy địa điểm');
    }

    // Kiểm tra địa điểm đang được dùng
    // trong ScheduleEntry
    const entryCount = await this.prisma.scheduleEntry.count({
      where: {
        locationId: id,
      },
    });

    if (entryCount > 0) {
      throw new BadRequestException(
        'Không thể xóa địa điểm vì đang được sử dụng trong lịch',
      );
    }

    await this.prisma.location.delete({
      where: {
        id,
      },
    });

    return {
      message: 'Xóa địa điểm thành công',
    };
  }
}
