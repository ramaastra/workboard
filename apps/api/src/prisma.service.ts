import { Global, Injectable, Module, OnModuleDestroy } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Global()
@Module({
  providers: [
    PrismaService,
    { provide: "WORKBOARD_PRISMA", useExisting: PrismaService },
  ],
  exports: [PrismaService, "WORKBOARD_PRISMA"],
})
export class PrismaModule {}
