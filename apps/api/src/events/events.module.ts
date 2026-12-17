import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuthGuard } from "../auth";
import { PrismaModule } from "../prisma.service";
import { EventsController } from "./events.controller";
import { EventsService } from "./events.service";
import { EventsStore } from "./events.store";

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: process.env.JWT_SECRET }),
  ],
  controllers: [EventsController],
  providers: [EventsService, EventsStore, AuthGuard],
  exports: [EventsService],
})
export class EventsModule {}
