import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import type { PrismaClient } from "@prisma/client";
import { AuthGuard } from "../auth";
import { PrismaModule } from "../prisma.service";
import { CategoriesController } from "./categories.controller";
import { CategoriesService } from "./categories.service";

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: process.env.JWT_SECRET }),
  ],
  controllers: [CategoriesController],
  providers: [
    AuthGuard,
    {
      provide: CategoriesService,
      useFactory: (db: PrismaClient) => new CategoriesService(db),
      inject: ["WORKBOARD_PRISMA"],
    },
  ],
})
export class CategoriesModule {}
