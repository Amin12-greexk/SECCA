import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { RolesGuard } from './roles.guard';
import { AnalyticsController } from '../modules/analytics/analytics.controller';
import { AuditDashboardController } from '../modules/audit-dashboard/audit-dashboard.controller';
import { AuditMonthlyController } from '../modules/audit-monthly/audit-monthly.controller';
import { MitraPortalController } from '../modules/mitra-portal/mitra-portal.controller';
import { PayrollMonthlyController } from '../modules/payroll-monthly/payroll-monthly.controller';
import { ProductionRoomsController } from '../modules/production-rooms/production-rooms.controller';
import { UsersController } from '../modules/users/users.controller';
import { WorkersController } from '../modules/workers/workers.controller';

function contextFor(
  controllerClass: new (...args: never[]) => unknown,
  handlerName: string,
  request: {
    method: string;
    url: string;
    user?: { role?: string; useCustomUiAccess?: boolean };
  },
): ExecutionContext {
  const handler = (controllerClass.prototype as Record<string, unknown>)[
    handlerName
  ];
  return {
    getClass: () => controllerClass,
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard - SUPERVISOR_PRODUKSI', () => {
  const guard = new RolesGuard(new Reflector());
  const spvUser = { role: 'supervisor_produksi', useCustomUiAccess: false };

  it('registers SUPERVISOR_PRODUKSI in Prisma UserRole enum', () => {
    expect(UserRole.SUPERVISOR_PRODUKSI).toBe('SUPERVISOR_PRODUKSI');
  });

  it('allows supervisor_produksi on dashboard analytics and performa endpoints', () => {
    expect(
      guard.canActivate(
        contextFor(AnalyticsController, 'getCapacity', {
          method: 'GET',
          url: '/api/analytics/manager/capacity',
          user: spvUser,
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        contextFor(AnalyticsController, 'getTrainerSummary', {
          method: 'GET',
          url: '/api/analytics/trainer/summary',
          user: spvUser,
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        contextFor(AuditDashboardController, 'importWorkbook', {
          method: 'POST',
          url: '/api/audit-dashboard/import',
          user: spvUser,
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        contextFor(AuditDashboardController, 'updatePersonColor', {
          method: 'PATCH',
          url: '/api/audit-dashboard/persons/1/color',
          user: spvUser,
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        contextFor(MitraPortalController, 'getPinStatus', {
          method: 'GET',
          url: '/api/mitra-portal/pins/status',
          user: spvUser,
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        contextFor(PayrollMonthlyController, 'listMonths', {
          method: 'GET',
          url: '/api/payroll-monthly/months',
          user: spvUser,
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        contextFor(ProductionRoomsController, 'findAll', {
          method: 'GET',
          url: '/api/production-rooms',
          user: spvUser,
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        contextFor(WorkersController, 'weeklyStats', {
          method: 'GET',
          url: '/api/workers/1/weekly-stats',
          user: spvUser,
        }),
      ),
    ).toBe(true);
  });

  it('denies supervisor_produksi on admin-only and room mutation endpoints', () => {
    expect(
      guard.canActivate(
        contextFor(AuditMonthlyController, 'getMonths', {
          method: 'GET',
          url: '/api/audit-monthly/months',
          user: spvUser,
        }),
      ),
    ).toBe(false);

    expect(
      guard.canActivate(
        contextFor(UsersController, 'findAll', {
          method: 'GET',
          url: '/api/users',
          user: spvUser,
        }),
      ),
    ).toBe(false);

    expect(
      guard.canActivate(
        contextFor(ProductionRoomsController, 'create', {
          method: 'POST',
          url: '/api/production-rooms',
          user: spvUser,
        }),
      ),
    ).toBe(false);
  });
});
