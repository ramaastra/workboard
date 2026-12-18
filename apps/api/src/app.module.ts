import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { JwtModule } from "@nestjs/jwt";
import { AuthController } from "./auth.controller";
import { PrismaModule } from "./prisma.service";
import { TasksModule } from "./tasks/tasks.module";
import { PrismaService } from "./prisma.service";
import { AuthGuard } from "./auth";
import { EventsModule } from "./events/events.module";
import { EmployeesModule } from "./employees/employees.module";
import { CategoriesModule } from "./categories/categories.module";
import { InvitationsModule } from "./invitations/invitations.module";
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be configured with at least 32 characters");
}

@Module({
  imports: [
    JwtModule.register({ secret: process.env.JWT_SECRET }),
    PrismaModule,
    TasksModule,
    EventsModule,
    EmployeesModule,
    CategoriesModule,
    InvitationsModule,
  ],
  controllers: [HealthController, AuthController],
  providers: [PrismaService, AuthGuard],
})
export class AppModule {}
