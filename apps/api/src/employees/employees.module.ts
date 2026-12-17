import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuthGuard } from "../auth";
import { PrismaModule } from "../prisma.service";
import { EmployeesController } from "./employees.controller";
import { EmployeesService } from "./employees.service";
import { hashEmployeePassword } from "./password-hasher";
import type { PrismaClient } from "@prisma/client";

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: process.env.JWT_SECRET }),
  ],
  controllers: [EmployeesController],
  providers: [
    AuthGuard,
    {
      provide: EmployeesService,
      useFactory: (db: PrismaClient) =>
        new EmployeesService(db, hashEmployeePassword),
      inject: ["WORKBOARD_PRISMA"],
    },
  ],
  exports: [EmployeesService],
})
export class EmployeesModule {}
