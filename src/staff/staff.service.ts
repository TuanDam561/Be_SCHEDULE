import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto, UpdateStaffDto } from './staff.dto';

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  // =========================
  // GET ALL STAFF
  // =========================

  async findAll() {
    const staffs = await this.prisma.staff.findMany({
      orderBy: {
        name: 'asc',
      },

      include: {
        department: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },

        user: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (staffs.length === 0) {
      return {
        message: 'Không có cán bộ',
        data: [],
      };
    }

    return {
      message: 'Lấy danh sách cán bộ thành công',
      data: staffs,
    };
  }

  // =========================
  // GET STAFF BY ID
  // =========================

  async findOne(id: string) {
    const staff = await this.prisma.staff.findUnique({
      where: {
        id,
      },

      include: {
        department: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },

        user: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!staff) {
      throw new NotFoundException('Không tìm thấy cán bộ');
    }

    return staff;
  }

  // =========================
  // CREATE
  // =========================

  async create(dto: CreateStaffDto) {
    // Nếu có departmentId thì kiểm tra
    if (dto.departmentId) {
      const department = await this.prisma.department.findUnique({
        where: {
          id: dto.departmentId,
        },
      });

      if (!department) {
        throw new BadRequestException('Department không tồn tại');
      }
    }

    // Nếu có userId thì kiểm tra
    if (dto.userId) {
      const user = await this.prisma.user.findUnique({
        where: {
          id: dto.userId,
        },
      });

      if (!user) {
        throw new BadRequestException('User không tồn tại');
      }

      // userId của Staff đang @unique
      const existingStaff = await this.prisma.staff.findUnique({
        where: {
          userId: dto.userId,
        },
      });

      if (existingStaff) {
        throw new BadRequestException('User này đã được gán cho Staff khác');
      }
    }

    const staff = await this.prisma.staff.create({
      data: {
        name: dto.name,

        position: dto.position ?? null,

        departmentId: dto.departmentId ?? null,

        userId: dto.userId ?? null,
      },

      include: {
        department: true,
        user: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
      },
    });

    return {
      message: 'Thêm cán bộ thành công',
      data: staff,
    };
  }

  // =========================
  // UPDATE
  // =========================

  async update(id: string, dto: UpdateStaffDto) {
    const existing = await this.prisma.staff.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy cán bộ');
    }

    if (dto.departmentId) {
      const department = await this.prisma.department.findUnique({
        where: {
          id: dto.departmentId,
        },
      });

      if (!department) {
        throw new BadRequestException('Department không tồn tại');
      }
    }

    if (dto.userId) {
      const user = await this.prisma.user.findUnique({
        where: {
          id: dto.userId,
        },
      });

      if (!user) {
        throw new BadRequestException('User không tồn tại');
      }

      const otherStaff = await this.prisma.staff.findFirst({
        where: {
          userId: dto.userId,
          NOT: {
            id,
          },
        },
      });

      if (otherStaff) {
        throw new BadRequestException('User này đã được gán cho Staff khác');
      }
    }

    const staff = await this.prisma.staff.update({
      where: {
        id,
      },

      data: {
        ...(dto.name !== undefined && {
          name: dto.name,
        }),

        ...(dto.position !== undefined && {
          position: dto.position,
        }),

        ...(dto.departmentId !== undefined && {
          departmentId: dto.departmentId,
        }),

        ...(dto.userId !== undefined && {
          userId: dto.userId,
        }),
      },

      include: {
        department: true,

        user: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
      },
    });

    return {
      message: 'Cập nhật cán bộ thành công',
      data: staff,
    };
  }

  // =========================
  // DELETE
  // =========================

  async remove(id: string) {
    const existing = await this.prisma.staff.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy cán bộ');
    }

    // Kiểm tra đang được dùng trong lịch
    const chairCount = await this.prisma.scheduleEntryChair.count({
      where: {
        staffId: id,
      },
    });

    const participantCount = await this.prisma.scheduleEntryParticipant.count({
      where: {
        staffId: id,
      },
    });

    if (chairCount > 0 || participantCount > 0) {
      throw new BadRequestException(
        'Không thể xóa cán bộ vì đang được sử dụng trong lịch',
      );
    }

    await this.prisma.staff.delete({
      where: {
        id,
      },
    });

    return {
      message: 'Xóa cán bộ thành công',
    };
  }
}
