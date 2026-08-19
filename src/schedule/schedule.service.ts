import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateScheduleDto } from './dto/create-schedule.dto';

import { UpdateScheduleDto } from './dto/update-schedule.dto';
export interface WeekDay {
  date: string;
  dayOfWeek: number;
  entries: any[];
}
@Injectable()
export class ScheduleService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tạo lịch cho cả một tuần.
   *
   * Một request sẽ tạo:
   *
   * Schedule
   * ├── Collaborators
   * └── Entries
   *      ├── Chairs
   *      ├── Participants
   *      └── Preparations
   */
  async create(dto: CreateScheduleDto, userId: string) {
    const owner = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true },
    });

    if (!owner) {
      throw new NotFoundException('Không tìm thấy người dùng đăng nhập');
    }

    const weekStart = this.parseDate(dto.weekStart);
    const weekEnd = this.parseDate(dto.weekEnd);

    // =========================
    // 1. Kiểm tra tuần
    // =========================

    if (weekStart.getDay() !== 1) {
      throw new BadRequestException('weekStart phải là thứ 2');
    }

    if (weekEnd.getDay() !== 0) {
      throw new BadRequestException('weekEnd phải là Chủ nhật');
    }

    const diff = weekEnd.getTime() - weekStart.getTime();

    const days = diff / (1000 * 60 * 60 * 24);

    if (days !== 6) {
      throw new BadRequestException(
        'Khoảng thời gian lịch phải đúng 7 ngày từ thứ 2 đến Chủ nhật',
      );
    }

    // =========================
    // 2. Kiểm tra từng entry
    // =========================

    for (const entry of dto.entries) {
      const entryDate = this.parseDate(entry.date);

      if (entryDate < weekStart || entryDate > weekEnd) {
        throw new BadRequestException(
          `Ngày ${entry.date} không thuộc tuần đang tạo`,
        );
      }
    }
    // =========================
    // 2.1. Kiểm tra dữ liệu vệ tinh
    // =========================

    for (const entry of dto.entries) {
      // -------------------------
      // Location
      // -------------------------

      if (entry.locationId) {
        const location = await this.prisma.location.findUnique({
          where: {
            id: entry.locationId,
          },
          select: {
            id: true,
          },
        });

        if (!location) {
          throw new BadRequestException(
            `Địa điểm không tồn tại: ${entry.locationId}`,
          );
        }
      }

      // -------------------------
      // Staff chủ trì
      // -------------------------

      if (entry.chairIds?.length) {
        const chairs = await this.prisma.staff.findMany({
          where: {
            id: {
              in: entry.chairIds,
            },
          },
          select: {
            id: true,
          },
        });

        const foundIds = new Set(chairs.map((staff) => staff.id));

        const missingIds = entry.chairIds.filter((id) => !foundIds.has(id));

        if (missingIds.length > 0) {
          throw new BadRequestException(
            `Staff chủ trì không tồn tại: ${missingIds.join(', ')}`,
          );
        }
      }

      // -------------------------
      // Staff tham gia
      // -------------------------

      if (entry.participantIds?.length) {
        const participants = await this.prisma.staff.findMany({
          where: {
            id: {
              in: entry.participantIds,
            },
          },
          select: {
            id: true,
          },
        });

        const foundIds = new Set(participants.map((staff) => staff.id));

        const missingIds = entry.participantIds.filter(
          (id) => !foundIds.has(id),
        );

        if (missingIds.length > 0) {
          throw new BadRequestException(
            `Staff tham gia không tồn tại: ${missingIds.join(', ')}`,
          );
        }
      }

      // -------------------------
      // Department chuẩn bị
      // -------------------------

      if (entry.preparationDepartmentIds?.length) {
        const departments = await this.prisma.department.findMany({
          where: {
            id: {
              in: entry.preparationDepartmentIds,
            },
          },
          select: {
            id: true,
          },
        });

        const foundIds = new Set(
          departments.map((department) => department.id),
        );

        const missingIds = entry.preparationDepartmentIds.filter(
          (id) => !foundIds.has(id),
        );

        if (missingIds.length > 0) {
          throw new BadRequestException(
            `Department chuẩn bị không tồn tại: ${missingIds.join(', ')}`,
          );
        }
      }
    }

    // =========================
    // 3. Kiểm tra lịch tuần đã tồn tại
    // =========================

    const existingSchedule = await this.prisma.schedule.findFirst({
      where: { weekStart, weekEnd },
      select: { id: true },
    });

    if (existingSchedule) {
      throw new ConflictException('Lịch tuần này đã tồn tại');
    }

    // =========================
    // 4. Tạo cả tuần trong transaction
    // =========================

    const schedule = await this.prisma.$transaction(async (tx) => {
      // -------------------------
      // Tạo Schedule
      // -------------------------

      const newSchedule = await tx.schedule.create({
        data: {
          title: dto.title,

          weekStart,

          weekEnd,

          visibility: dto.visibility,

          ownerId: userId,
        },
      });

      // -------------------------
      // Tạo Collaborators
      // -------------------------

      if (dto.collaborators && dto.collaborators.length > 0) {
        await tx.scheduleCollaborator.createMany({
          data: dto.collaborators.map((item) => ({
            scheduleId: newSchedule.id,

            userId: item.userId,

            permission: item.permission,
          })),
        });
      }

      // -------------------------
      // Tạo toàn bộ Entry
      // -------------------------

      for (const entry of dto.entries) {
        const newEntry = await tx.scheduleEntry.create({
          data: {
            scheduleId: newSchedule.id,

            date: this.parseDate(entry.date),

            session: entry.session,

            startTime: entry.startTime ? this.parseTime(entry.startTime) : null,

            endTime: entry.endTime ? this.parseTime(entry.endTime) : null,

            content: entry.content,

            locationId: entry.locationId ?? null,
          },
        });

        // -------------------------
        // Chủ trì
        // -------------------------

        if (entry.chairIds && entry.chairIds.length > 0) {
          await tx.scheduleEntryChair.createMany({
            data: entry.chairIds.map((staffId) => ({
              entryId: newEntry.id,

              staffId,
            })),

            skipDuplicates: true,
          });
        }

        // -------------------------
        // Thành phần
        // -------------------------

        if (entry.participantIds && entry.participantIds.length > 0) {
          await tx.scheduleEntryParticipant.createMany({
            data: entry.participantIds.map((staffId) => ({
              entryId: newEntry.id,

              staffId,
            })),

            skipDuplicates: true,
          });
        }

        // -------------------------
        // Đơn vị chuẩn bị
        // -------------------------

        if (
          entry.preparationDepartmentIds &&
          entry.preparationDepartmentIds.length > 0
        ) {
          await tx.scheduleEntryPreparation.createMany({
            data: entry.preparationDepartmentIds.map((departmentId) => ({
              entryId: newEntry.id,

              departmentId,
            })),

            skipDuplicates: true,
          });
        }
      }

      return newSchedule;
    });

    return {
      message: 'Tạo lịch tuần thành công',

      data: {
        id: schedule.id,

        title: schedule.title,

        weekStart: this.formatDate(schedule.weekStart),

        weekEnd: this.formatDate(schedule.weekEnd),
      },
    };
  }

  //=========================
  // Lấy lịch tuần
  //=========================
  async getWeek(dateString: string) {
    if (!dateString) {
      throw new BadRequestException('Vui lòng truyền date');
    }

    const selectedDate = this.parseDate(dateString);

    // =========================
    // Tìm thứ 2 của tuần
    // =========================

    const day = selectedDate.getUTCDay();

    const diffToMonday = day === 0 ? -6 : 1 - day;

    const weekStart = new Date(selectedDate);

    weekStart.setUTCDate(weekStart.getUTCDate() + diffToMonday);

    // =========================
    // Chủ nhật
    // =========================

    const weekEnd = new Date(weekStart);

    weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);

    // =========================
    // Query Schedule
    // =========================

    const schedule = await this.prisma.schedule.findFirst({
      where: {
        weekStart,
        weekEnd,
      },

      include: {
        owner: {
          select: {
            id: true,
            username: true,
          },
        },

        collaborators: {
          select: {
            id: true,
            permission: true,

            user: {
              select: {
                id: true,
                username: true,
              },
            },
          },
        },

        entries: {
          orderBy: [
            {
              date: 'asc',
            },
            {
              startTime: 'asc',
            },
          ],

          include: {
            location: {
              select: {
                id: true,
                name: true,
                address: true,
              },
            },

            chairs: {
              include: {
                staff: {
                  select: {
                    id: true,
                    name: true,
                    position: true,

                    department: {
                      select: {
                        name: true,
                      },
                    },
                  },
                },
              },
            },

            participants: {
              include: {
                staff: {
                  select: {
                    id: true,
                    name: true,
                    position: true,

                    department: {
                      select: {
                        name: true,
                      },
                    },
                  },
                },
              },
            },

            preparations: {
              include: {
                department: {
                  select: {
                    id: true,
                    name: true,
                    code: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    // =========================
    // Không có lịch tuần này
    // =========================

    if (!schedule) {
      return {
        data: {
          schedule: null,

          week: {
            weekStart: this.formatDate(weekStart),

            weekEnd: this.formatDate(weekEnd),
          },

          days: this.createEmptyWeek(weekStart),
        },
      };
    }

    // =========================
    // Format dữ liệu
    // =========================

    return {
      data: {
        schedule: {
          id: schedule.id,
          title: schedule.title,
          visibility: schedule.visibility,

          owner: schedule.owner,

          collaborators: schedule.collaborators.map((item) => ({
            id: item.user.id,
            username: item.user.username,
            permission: item.permission,
          })),
        },

        week: {
          weekStart: this.formatDate(weekStart),

          weekEnd: this.formatDate(weekEnd),
        },

        days: this.buildWeekDays(weekStart, schedule.entries),
      },
    };
  }

  // ========================
  // Update schedule
  // ========================
  async update(scheduleId: string, dto: UpdateScheduleDto, userId: string) {
    // =========================
    // 1. Kiểm tra Schedule
    // =========================

    const existing = await this.prisma.schedule.findUnique({
      where: {
        id: scheduleId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy lịch');
    }

    if (existing.ownerId !== userId) {
      throw new NotFoundException(
        'Không tìm thấy lịch hoặc bạn không có quyền cập nhật lịch này',
      );
    }

    // =========================
    // 2. Xác định tuần
    // =========================

    const weekStart = dto.weekStart
      ? this.parseDate(dto.weekStart)
      : existing.weekStart;

    const weekEnd = dto.weekEnd
      ? this.parseDate(dto.weekEnd)
      : existing.weekEnd;

    // =========================
    // 3. Validate tuần
    // =========================

    if (weekStart.getUTCDay() !== 1) {
      throw new BadRequestException('weekStart phải là thứ 2');
    }

    if (weekEnd.getUTCDay() !== 0) {
      throw new BadRequestException('weekEnd phải là Chủ nhật');
    }

    const diff = weekEnd.getTime() - weekStart.getTime();

    const days = diff / (1000 * 60 * 60 * 24);

    if (days !== 6) {
      throw new BadRequestException('Khoảng thời gian phải đúng 7 ngày');
    }

    // =========================
    // 4. Validate entries
    // =========================

    for (const entry of dto.entries) {
      const entryDate = this.parseDate(entry.date);

      if (entryDate < weekStart || entryDate > weekEnd) {
        throw new BadRequestException(
          `Ngày ${entry.date} không thuộc tuần đang cập nhật`,
        );
      }
    }

    // =========================
    // 5. Kiểm tra trùng tuần nếu đổi tuần
    // =========================

    const changedWeek =
      weekStart.getTime() !== existing.weekStart.getTime() ||
      weekEnd.getTime() !== existing.weekEnd.getTime();

    if (changedWeek) {
      const duplicateSchedule = await this.prisma.schedule.findFirst({
        where: {
          weekStart,
          weekEnd,
          NOT: { id: scheduleId },
        },
        select: { id: true },
      });

      if (duplicateSchedule) {
        throw new ConflictException('Lịch tuần này đã tồn tại');
      }
    }

    // =========================
    // 6. Transaction
    // =========================

    const schedule = await this.prisma.$transaction(async (tx) => {
      // -------------------------
      // Update Schedule
      // -------------------------

      const updatedSchedule = await tx.schedule.update({
        where: {
          id: scheduleId,
        },

        data: {
          ...(dto.title !== undefined && {
            title: dto.title,
          }),

          weekStart,

          weekEnd,

          ...(dto.visibility !== undefined && {
            visibility: dto.visibility,
          }),

          // ownerId không được cập nhật từ DTO.
          // Chủ sở hữu lấy từ JWT khi tạo lịch.
        },
      });

      // =========================
      // Xóa dữ liệu con cũ
      // =========================

      const oldEntries = await tx.scheduleEntry.findMany({
        where: {
          scheduleId,
        },

        select: {
          id: true,
        },
      });

      const oldEntryIds = oldEntries.map((entry) => entry.id);

      if (oldEntryIds.length > 0) {
        // Chairs
        await tx.scheduleEntryChair.deleteMany({
          where: {
            entryId: {
              in: oldEntryIds,
            },
          },
        });

        // Participants
        await tx.scheduleEntryParticipant.deleteMany({
          where: {
            entryId: {
              in: oldEntryIds,
            },
          },
        });

        // Preparations
        await tx.scheduleEntryPreparation.deleteMany({
          where: {
            entryId: {
              in: oldEntryIds,
            },
          },
        });

        // Entries
        await tx.scheduleEntry.deleteMany({
          where: {
            scheduleId,
          },
        });
      }

      // =========================
      // Collaborators
      // =========================

      if (dto.collaborators !== undefined) {
        await tx.scheduleCollaborator.deleteMany({
          where: {
            scheduleId,
          },
        });

        if (dto.collaborators.length > 0) {
          await tx.scheduleCollaborator.createMany({
            data: dto.collaborators.map((item) => ({
              scheduleId,

              userId: item.userId,

              permission: item.permission,
            })),
          });
        }
      }

      // =========================
      // Tạo lại Entries
      // =========================

      for (const entry of dto.entries) {
        const newEntry = await tx.scheduleEntry.create({
          data: {
            scheduleId,

            date: this.parseDate(entry.date),

            session: entry.session,

            startTime: entry.startTime ? this.parseTime(entry.startTime) : null,

            endTime: entry.endTime ? this.parseTime(entry.endTime) : null,

            content: entry.content,

            locationId: entry.locationId ?? null,
          },
        });

        // -------------------------
        // Chairs
        // -------------------------

        if (entry.chairIds?.length) {
          await tx.scheduleEntryChair.createMany({
            data: entry.chairIds.map((staffId) => ({
              entryId: newEntry.id,

              staffId,
            })),

            skipDuplicates: true,
          });
        }

        // -------------------------
        // Participants
        // -------------------------

        if (entry.participantIds?.length) {
          await tx.scheduleEntryParticipant.createMany({
            data: entry.participantIds.map((staffId) => ({
              entryId: newEntry.id,

              staffId,
            })),

            skipDuplicates: true,
          });
        }

        // -------------------------
        // Preparations
        // -------------------------

        if (entry.preparationDepartmentIds?.length) {
          await tx.scheduleEntryPreparation.createMany({
            data: entry.preparationDepartmentIds.map((departmentId) => ({
              entryId: newEntry.id,

              departmentId,
            })),

            skipDuplicates: true,
          });
        }
      }

      return updatedSchedule;
    });

    return {
      message: 'Cập nhật lịch thành công',

      data: {
        id: schedule.id,

        title: schedule.title,

        weekStart: this.formatDate(schedule.weekStart),

        weekEnd: this.formatDate(schedule.weekEnd),
      },
    };
  }

  // =============================
  // Helper
  // =============================
  private createEmptyWeek(weekStart: Date): WeekDay[] {
    const days: WeekDay[] = [];

    for (let i = 0; i < 7; i++) {
      const date = new Date(weekStart);

      date.setUTCDate(date.getUTCDate() + i);

      days.push({
        date: this.formatDate(date),

        dayOfWeek: date.getUTCDay() === 0 ? 7 : date.getUTCDay(),

        entries: [],
      });
    }

    return days;
  }

  private buildWeekDays(weekStart: Date, entries: any[]): WeekDay[] {
    const days = this.createEmptyWeek(weekStart);

    for (const entry of entries) {
      const date = this.formatDate(entry.date);

      const day = days.find((item) => item.date === date);

      if (!day) {
        continue;
      }

      day.entries.push({
        id: entry.id,

        session: entry.session,

        startTime: entry.startTime ? this.formatTime(entry.startTime) : null,

        endTime: entry.endTime ? this.formatTime(entry.endTime) : null,

        content: entry.content,

        location: entry.location
          ? {
              id: entry.location.id,
              name: entry.location.name,
              address: entry.location.address,
            }
          : null,

        chairs: entry.chairs.map((item) => ({
          id: item.staff.id,
          name: item.staff.name,
          position: item.staff.position,
          department: item.staff.department?.name ?? null,
        })),

        participants: entry.participants.map((item) => ({
          id: item.staff.id,
          name: item.staff.name,
          position: item.staff.position,
          department: item.staff.department?.name ?? null,
        })),

        preparations: entry.preparations.map((item) => ({
          id: item.department.id,
          name: item.department.name,
          code: item.department.code,
        })),
      });
    }

    return days;
  }
  private formatTime(date: Date) {
    return date.toISOString().substring(11, 16);
  }

  private parseDate(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(`Ngày không hợp lệ: ${value}`);
    }

    return date;
  }

  private parseTime(value: string): Date {
    const date = new Date(`1970-01-01T${value}:00.000Z`);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(`Thời gian không hợp lệ: ${value}`);
    }

    return date;
  }

  private formatDate(date: Date) {
    return date.toISOString().split('T')[0];
  }
}

// import {
//   BadRequestException,
//   Injectable,
//   NotFoundException,
// } from '@nestjs/common';

// import { PrismaService } from '../prisma/prisma.service';
// import { CreateScheduleDto } from './dto/create-schedule.dto';

// import { UpdateScheduleDto } from './dto/update-schedule.dto';
// export interface WeekDay {
//   date: string;
//   dayOfWeek: number;
//   entries: any[];
// }
// @Injectable()
// export class ScheduleService {
//   constructor(private readonly prisma: PrismaService) {}

//   /**
//    * Tạo lịch cho cả một tuần.
//    *
//    * Một request sẽ tạo:
//    *
//    * Schedule
//    * ├── Collaborators
//    * └── Entries
//    *      ├── Chairs
//    *      ├── Participants
//    *      └── Preparations
//    */
//   async create(dto: CreateScheduleDto) {
//     const weekStart = this.parseDate(dto.weekStart);
//     const weekEnd = this.parseDate(dto.weekEnd);

//     // =========================
//     // 1. Kiểm tra tuần
//     // =========================

//     if (weekStart.getDay() !== 1) {
//       throw new BadRequestException('weekStart phải là thứ 2');
//     }

//     if (weekEnd.getDay() !== 0) {
//       throw new BadRequestException('weekEnd phải là Chủ nhật');
//     }

//     const diff = weekEnd.getTime() - weekStart.getTime();

//     const days = diff / (1000 * 60 * 60 * 24);

//     if (days !== 6) {
//       throw new BadRequestException(
//         'Khoảng thời gian lịch phải đúng 7 ngày từ thứ 2 đến Chủ nhật',
//       );
//     }

//     // =========================
//     // 2. Kiểm tra từng entry
//     // =========================

//     for (const entry of dto.entries) {
//       const entryDate = this.parseDate(entry.date);

//       if (entryDate < weekStart || entryDate > weekEnd) {
//         throw new BadRequestException(
//           `Ngày ${entry.date} không thuộc tuần đang tạo`,
//         );
//       }
//     }

//     // =========================
//     // 3. Tạo cả tuần trong transaction
//     // =========================

//     const schedule = await this.prisma.$transaction(async (tx) => {
//       // -------------------------
//       // Tạo Schedule
//       // -------------------------

//       const newSchedule = await tx.schedule.create({
//         data: {
//           title: dto.title,

//           weekStart,

//           weekEnd,

//           visibility: dto.visibility,

//           ownerId: dto.ownerId,
//         },
//       });

//       // -------------------------
//       // Tạo Collaborators
//       // -------------------------

//       if (dto.collaborators && dto.collaborators.length > 0) {
//         await tx.scheduleCollaborator.createMany({
//           data: dto.collaborators.map((item) => ({
//             scheduleId: newSchedule.id,

//             userId: item.userId,

//             permission: item.permission,
//           })),
//         });
//       }

//       // -------------------------
//       // Tạo toàn bộ Entry
//       // -------------------------

//       for (const entry of dto.entries) {
//         const newEntry = await tx.scheduleEntry.create({
//           data: {
//             scheduleId: newSchedule.id,

//             date: this.parseDate(entry.date),

//             session: entry.session,

//             startTime: entry.startTime ? this.parseTime(entry.startTime) : null,

//             endTime: entry.endTime ? this.parseTime(entry.endTime) : null,

//             content: entry.content,

//             locationId: entry.locationId ?? null,
//           },
//         });

//         // -------------------------
//         // Chủ trì
//         // -------------------------

//         if (entry.chairIds && entry.chairIds.length > 0) {
//           await tx.scheduleEntryChair.createMany({
//             data: entry.chairIds.map((staffId) => ({
//               entryId: newEntry.id,

//               staffId,
//             })),

//             skipDuplicates: true,
//           });
//         }

//         // -------------------------
//         // Thành phần
//         // -------------------------

//         if (entry.participantIds && entry.participantIds.length > 0) {
//           await tx.scheduleEntryParticipant.createMany({
//             data: entry.participantIds.map((staffId) => ({
//               entryId: newEntry.id,

//               staffId,
//             })),

//             skipDuplicates: true,
//           });
//         }

//         // -------------------------
//         // Đơn vị chuẩn bị
//         // -------------------------

//         if (
//           entry.preparationDepartmentIds &&
//           entry.preparationDepartmentIds.length > 0
//         ) {
//           await tx.scheduleEntryPreparation.createMany({
//             data: entry.preparationDepartmentIds.map((departmentId) => ({
//               entryId: newEntry.id,

//               departmentId,
//             })),

//             skipDuplicates: true,
//           });
//         }
//       }

//       return newSchedule;
//     });

//     return {
//       message: 'Tạo lịch tuần thành công',

//       data: {
//         id: schedule.id,

//         title: schedule.title,

//         weekStart: this.formatDate(schedule.weekStart),

//         weekEnd: this.formatDate(schedule.weekEnd),
//       },
//     };
//   }

//   //=========================
//   // Lấy lịch tuần
//   //=========================
//   async getWeek(dateString: string) {
//     if (!dateString) {
//       throw new BadRequestException('Vui lòng truyền date');
//     }

//     const selectedDate = this.parseDate(dateString);

//     // =========================
//     // Tìm thứ 2 của tuần
//     // =========================

//     const day = selectedDate.getUTCDay();

//     const diffToMonday = day === 0 ? -6 : 1 - day;

//     const weekStart = new Date(selectedDate);

//     weekStart.setUTCDate(weekStart.getUTCDate() + diffToMonday);

//     // =========================
//     // Chủ nhật
//     // =========================

//     const weekEnd = new Date(weekStart);

//     weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);

//     // =========================
//     // Query Schedule
//     // =========================

//     const schedule = await this.prisma.schedule.findFirst({
//       where: {
//         weekStart,
//         weekEnd,
//       },

//       include: {
//         owner: {
//           select: {
//             id: true,
//             username: true,
//           },
//         },

//         collaborators: {
//           select: {
//             id: true,
//             permission: true,

//             user: {
//               select: {
//                 id: true,
//                 username: true,
//               },
//             },
//           },
//         },

//         entries: {
//           orderBy: [
//             {
//               date: 'asc',
//             },
//             {
//               startTime: 'asc',
//             },
//           ],

//           include: {
//             location: {
//               select: {
//                 id: true,
//                 name: true,
//                 address: true,
//               },
//             },

//             chairs: {
//               include: {
//                 staff: {
//                   select: {
//                     id: true,
//                     name: true,
//                     position: true,

//                     department: {
//                       select: {
//                         name: true,
//                       },
//                     },
//                   },
//                 },
//               },
//             },

//             participants: {
//               include: {
//                 staff: {
//                   select: {
//                     id: true,
//                     name: true,
//                     position: true,

//                     department: {
//                       select: {
//                         name: true,
//                       },
//                     },
//                   },
//                 },
//               },
//             },

//             preparations: {
//               include: {
//                 department: {
//                   select: {
//                     id: true,
//                     name: true,
//                     code: true,
//                   },
//                 },
//               },
//             },
//           },
//         },
//       },
//     });

//     // =========================
//     // Không có lịch tuần này
//     // =========================

//     if (!schedule) {
//       return {
//         data: {
//           schedule: null,

//           week: {
//             weekStart: this.formatDate(weekStart),

//             weekEnd: this.formatDate(weekEnd),
//           },

//           days: this.createEmptyWeek(weekStart),
//         },
//       };
//     }

//     // =========================
//     // Format dữ liệu
//     // =========================

//     return {
//       data: {
//         schedule: {
//           id: schedule.id,
//           title: schedule.title,
//           visibility: schedule.visibility,

//           owner: schedule.owner,

//           collaborators: schedule.collaborators.map((item) => ({
//             id: item.user.id,
//             username: item.user.username,
//             permission: item.permission,
//           })),
//         },

//         week: {
//           weekStart: this.formatDate(weekStart),

//           weekEnd: this.formatDate(weekEnd),
//         },

//         days: this.buildWeekDays(weekStart, schedule.entries),
//       },
//     };
//   }

//   // ========================
//   // Update schedule
//   // ========================
//   async update(scheduleId: string, dto: UpdateScheduleDto) {
//     // =========================
//     // 1. Kiểm tra Schedule
//     // =========================

//     const existing = await this.prisma.schedule.findUnique({
//       where: {
//         id: scheduleId,
//       },
//     });

//     if (!existing) {
//       throw new NotFoundException('Không tìm thấy lịch');
//     }

//     // =========================
//     // 2. Xác định tuần
//     // =========================

//     const weekStart = dto.weekStart
//       ? this.parseDate(dto.weekStart)
//       : existing.weekStart;

//     const weekEnd = dto.weekEnd
//       ? this.parseDate(dto.weekEnd)
//       : existing.weekEnd;

//     // =========================
//     // 3. Validate tuần
//     // =========================

//     if (weekStart.getUTCDay() !== 1) {
//       throw new BadRequestException('weekStart phải là thứ 2');
//     }

//     if (weekEnd.getUTCDay() !== 0) {
//       throw new BadRequestException('weekEnd phải là Chủ nhật');
//     }

//     const diff = weekEnd.getTime() - weekStart.getTime();

//     const days = diff / (1000 * 60 * 60 * 24);

//     if (days !== 6) {
//       throw new BadRequestException('Khoảng thời gian phải đúng 7 ngày');
//     }

//     // =========================
//     // 4. Validate entries
//     // =========================

//     for (const entry of dto.entries) {
//       const entryDate = this.parseDate(entry.date);

//       if (entryDate < weekStart || entryDate > weekEnd) {
//         throw new BadRequestException(
//           `Ngày ${entry.date} không thuộc tuần đang cập nhật`,
//         );
//       }
//     }

//     // =========================
//     // 5. Transaction
//     // =========================

//     const schedule = await this.prisma.$transaction(async (tx) => {
//       // -------------------------
//       // Update Schedule
//       // -------------------------

//       const updatedSchedule = await tx.schedule.update({
//         where: {
//           id: scheduleId,
//         },

//         data: {
//           ...(dto.title !== undefined && {
//             title: dto.title,
//           }),

//           weekStart,

//           weekEnd,

//           ...(dto.visibility !== undefined && {
//             visibility: dto.visibility,
//           }),

//           ...(dto.ownerId !== undefined && {
//             ownerId: dto.ownerId,
//           }),
//         },
//       });

//       // =========================
//       // Xóa dữ liệu con cũ
//       // =========================

//       const oldEntries = await tx.scheduleEntry.findMany({
//         where: {
//           scheduleId,
//         },

//         select: {
//           id: true,
//         },
//       });

//       const oldEntryIds = oldEntries.map((entry) => entry.id);

//       if (oldEntryIds.length > 0) {
//         // Chairs
//         await tx.scheduleEntryChair.deleteMany({
//           where: {
//             entryId: {
//               in: oldEntryIds,
//             },
//           },
//         });

//         // Participants
//         await tx.scheduleEntryParticipant.deleteMany({
//           where: {
//             entryId: {
//               in: oldEntryIds,
//             },
//           },
//         });

//         // Preparations
//         await tx.scheduleEntryPreparation.deleteMany({
//           where: {
//             entryId: {
//               in: oldEntryIds,
//             },
//           },
//         });

//         // Entries
//         await tx.scheduleEntry.deleteMany({
//           where: {
//             scheduleId,
//           },
//         });
//       }

//       // =========================
//       // Collaborators
//       // =========================

//       if (dto.collaborators !== undefined) {
//         await tx.scheduleCollaborator.deleteMany({
//           where: {
//             scheduleId,
//           },
//         });

//         if (dto.collaborators.length > 0) {
//           await tx.scheduleCollaborator.createMany({
//             data: dto.collaborators.map((item) => ({
//               scheduleId,

//               userId: item.userId,

//               permission: item.permission,
//             })),
//           });
//         }
//       }

//       // =========================
//       // Tạo lại Entries
//       // =========================

//       for (const entry of dto.entries) {
//         const newEntry = await tx.scheduleEntry.create({
//           data: {
//             scheduleId,

//             date: this.parseDate(entry.date),

//             session: entry.session,

//             startTime: entry.startTime ? this.parseTime(entry.startTime) : null,

//             endTime: entry.endTime ? this.parseTime(entry.endTime) : null,

//             content: entry.content,

//             locationId: entry.locationId ?? null,
//           },
//         });

//         // -------------------------
//         // Chairs
//         // -------------------------

//         if (entry.chairIds?.length) {
//           await tx.scheduleEntryChair.createMany({
//             data: entry.chairIds.map((staffId) => ({
//               entryId: newEntry.id,

//               staffId,
//             })),

//             skipDuplicates: true,
//           });
//         }

//         // -------------------------
//         // Participants
//         // -------------------------

//         if (entry.participantIds?.length) {
//           await tx.scheduleEntryParticipant.createMany({
//             data: entry.participantIds.map((staffId) => ({
//               entryId: newEntry.id,

//               staffId,
//             })),

//             skipDuplicates: true,
//           });
//         }

//         // -------------------------
//         // Preparations
//         // -------------------------

//         if (entry.preparationDepartmentIds?.length) {
//           await tx.scheduleEntryPreparation.createMany({
//             data: entry.preparationDepartmentIds.map((departmentId) => ({
//               entryId: newEntry.id,

//               departmentId,
//             })),

//             skipDuplicates: true,
//           });
//         }
//       }

//       return updatedSchedule;
//     });

//     return {
//       message: 'Cập nhật lịch thành công',

//       data: {
//         id: schedule.id,

//         title: schedule.title,

//         weekStart: this.formatDate(schedule.weekStart),

//         weekEnd: this.formatDate(schedule.weekEnd),
//       },
//     };
//   }

//   // =============================
//   // Helper
//   // =============================
//   private createEmptyWeek(weekStart: Date): WeekDay[] {
//     const days: WeekDay[] = [];

//     for (let i = 0; i < 7; i++) {
//       const date = new Date(weekStart);

//       date.setUTCDate(date.getUTCDate() + i);

//       days.push({
//         date: this.formatDate(date),

//         dayOfWeek: date.getUTCDay() === 0 ? 7 : date.getUTCDay(),

//         entries: [],
//       });
//     }

//     return days;
//   }

//   private buildWeekDays(weekStart: Date, entries: any[]): WeekDay[] {
//     const days = this.createEmptyWeek(weekStart);

//     for (const entry of entries) {
//       const date = this.formatDate(entry.date);

//       const day = days.find((item) => item.date === date);

//       if (!day) {
//         continue;
//       }

//       day.entries.push({
//         id: entry.id,

//         session: entry.session,

//         startTime: entry.startTime ? this.formatTime(entry.startTime) : null,

//         endTime: entry.endTime ? this.formatTime(entry.endTime) : null,

//         content: entry.content,

//         location: entry.location
//           ? {
//               id: entry.location.id,
//               name: entry.location.name,
//               address: entry.location.address,
//             }
//           : null,

//         chairs: entry.chairs.map((item) => ({
//           id: item.staff.id,
//           name: item.staff.name,
//           position: item.staff.position,
//           department: item.staff.department?.name ?? null,
//         })),

//         participants: entry.participants.map((item) => ({
//           id: item.staff.id,
//           name: item.staff.name,
//           position: item.staff.position,
//           department: item.staff.department?.name ?? null,
//         })),

//         preparations: entry.preparations.map((item) => ({
//           id: item.department.id,
//           name: item.department.name,
//           code: item.department.code,
//         })),
//       });
//     }

//     return days;
//   }
//   private formatTime(date: Date) {
//     return date.toISOString().substring(11, 16);
//   }

//   private parseDate(value: string): Date {
//     const date = new Date(`${value}T00:00:00.000Z`);

//     if (Number.isNaN(date.getTime())) {
//       throw new BadRequestException(`Ngày không hợp lệ: ${value}`);
//     }

//     return date;
//   }

//   private parseTime(value: string): Date {
//     const date = new Date(`1970-01-01T${value}:00.000Z`);

//     if (Number.isNaN(date.getTime())) {
//       throw new BadRequestException(`Thời gian không hợp lệ: ${value}`);
//     }

//     return date;
//   }

//   private formatDate(date: Date) {
//     return date.toISOString().split('T')[0];
//   }
// }
