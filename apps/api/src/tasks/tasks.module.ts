import { Module } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { TasksController } from "./tasks.controller";
import { TasksService } from "./tasks.service";
import { PrismaModule } from "../prisma.service";
import { JwtModule } from "@nestjs/jwt";
import { AuthGuard } from "../auth";
import { EventsService } from "../events/events.service";
import { EventsModule } from "../events/events.module";

// The application module binds this token to its shared PrismaService (implemented with auth/core wiring).
@Module({
  controllers: [TasksController],
  imports: [
    PrismaModule,
    JwtModule.register({ secret: process.env.JWT_SECRET }),
    EventsModule,
  ],
  providers: [
    AuthGuard,
    {
      provide: TasksService,
      useFactory: (db: PrismaClient, events: EventsService) =>
        new TasksService(db, events),
      inject: ["WORKBOARD_PRISMA", EventsService],
    },
  ],
  exports: [TasksService],
})
export class TasksModule {}
