import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import type { PrismaClient } from "@prisma/client";
import { AuthGuard } from "../auth";
import { PrismaModule } from "../prisma.service";
import { InvitationMailer } from "./invitation-mailer.service";
import { InvitationsController } from "./invitations.controller";
import { InvitationsService } from "./invitations.service";

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: process.env.JWT_SECRET }),
  ],
  controllers: [InvitationsController],
  providers: [
    AuthGuard,
    InvitationMailer,
    {
      provide: InvitationsService,
      useFactory: (db: PrismaClient, mailer: InvitationMailer) =>
        new InvitationsService(db, mailer),
      inject: ["WORKBOARD_PRISMA", InvitationMailer],
    },
  ],
})
export class InvitationsModule {}
