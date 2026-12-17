import { Controller, Get, HttpException, HttpStatus } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import mongoose from "mongoose";

@Controller("health")
export class HealthController {
  @Get()
  live() {
    return { status: "ok" };
  }

  @Get("ready")
  async ready() {
    const postgres = new PrismaClient();
    const mongo = mongoose.createConnection();
    const [pgResult, mongoResult] = await Promise.allSettled([
      postgres.$queryRaw`SELECT 1`,
      mongo.openUri(
        process.env.MONGODB_URI ?? "mongodb://localhost:27017/workboard",
        {
          serverSelectionTimeoutMS: 2000,
        },
      ),
    ]);
    await Promise.allSettled([postgres.$disconnect(), mongo.close()]);
    const checks = {
      postgres: pgResult.status === "fulfilled" ? "up" : "down",
      mongo: mongoResult.status === "fulfilled" ? "up" : "down",
    };
    // Analytics is best effort; PostgreSQL is required for the application.
    if (checks.postgres === "down") {
      throw new HttpException(
        { status: "unavailable", checks },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { status: checks.mongo === "up" ? "ok" : "degraded", checks };
  }
}
