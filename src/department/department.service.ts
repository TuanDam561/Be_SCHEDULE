import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateDepartmentDto, UpdateDepartmentDto } from './department.dto';

@Injectable()
export class DepartmentService {
  constructor(private readonly prisma: PrismaService) {}

  // =========================
  // GET ALL
  // =========================

  async findAll() {
    const departments = await this.prisma.department.findMany({
      orderBy: {
        name: 'asc',
      },
    });

    if (departments.length === 0) {
      return {
        message: 'Không có phòng ban',
        data: [],
      };
    }

    return {
      message: 'Lấy danh sách phòng ban thành công',
      data: departments,
    };
  }

  // =========================
  // GET ONE
  // =========================

  async findOne(id: string) {
    const department = await this.prisma.department.findUnique({
      where: {
        id,
      },
    });

    if (!department) {
      throw new NotFoundException('Không tìm thấy phòng ban');
    }

    return {
      message: 'Lấy thông tin phòng ban thành công',
      data: department,
    };
  }

  // =========================
  // CREATE
  // =========================

  async create(dto: CreateDepartmentDto) {
    if (!dto.name.trim()) {
      throw new BadRequestException('Tên phòng ban không được để trống');
    }

    const department = await this.prisma.department.create({
      data: {
        name: dto.name.trim(),

        code: dto.code?.trim() || null,
      },
    });

    return {
      message: 'Thêm phòng ban thành công',
      data: department,
    };
  }

  // =========================
  // UPDATE
  // =========================

  async update(id: string, dto: UpdateDepartmentDto) {
    const existing = await this.prisma.department.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy phòng ban');
    }

    if (dto.name !== undefined && !dto.name.trim()) {
      throw new BadRequestException('Tên phòng ban không được để trống');
    }

    const department = await this.prisma.department.update({
      where: {
        id,
      },

      data: {
        ...(dto.name !== undefined && {
          name: dto.name.trim(),
        }),

        ...(dto.code !== undefined && {
          code: dto.code.trim() || null,
        }),
      },
    });

    return {
      message: 'Cập nhật phòng ban thành công',
      data: department,
    };
  }

  // =========================
  // DELETE
  // =========================

  async remove(id: string) {
    const existing = await this.prisma.department.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy phòng ban');
    }

    // Department đang được Staff sử dụng?
    const staffCount = await this.prisma.staff.count({
      where: {
        departmentId: id,
      },
    });

    if (staffCount > 0) {
      throw new BadRequestException(
        'Không thể xóa phòng ban vì đang có cán bộ thuộc phòng ban này',
      );
    }

    // Department đang được dùng
    // trong phần phân công chuẩn bị?
    const preparationCount = await this.prisma.scheduleEntryPreparation.count({
      where: {
        departmentId: id,
      },
    });

    if (preparationCount > 0) {
      throw new BadRequestException(
        'Không thể xóa phòng ban vì đang được sử dụng trong lịch công tác',
      );
    }

    await this.prisma.department.delete({
      where: {
        id,
      },
    });

    return {
      message: 'Xóa phòng ban thành công',
    };
  }
}
