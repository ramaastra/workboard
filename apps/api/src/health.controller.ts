import { Controller, Get, HttpException, HttpStatus } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import mongoose from "mongoose";
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
import { ApiErrorDto, HealthDto } from "./openapi.dto";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  @Get()
  @ApiOperation({ summary: "Check API liveness" })
  @ApiOkResponse({ schema: { example: { status: "ok" } } })
  live() {
    return { status: "ok" };
  }

  @Get("ready")
  @ApiOperation({ summary: "Check PostgreSQL and MongoDB readiness" })
  @ApiOkResponse({
    type: HealthDto,
    description:
      "MongoDB may be down while PostgreSQL is up; the API then reports degraded status.",
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorDto,
    description: "PostgreSQL is unavailable.",
  })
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
