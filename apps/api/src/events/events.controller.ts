import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { Actor, AuthGuard, CurrentActor } from "../auth";
import { EventsService } from "./events.service";
import {
  assertEventAdmin,
  createFrontendEventInput,
  parseEventQuery,
} from "./events.validation";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiServiceUnavailableResponse,
} from "@nestjs/swagger";
import {
  ApiErrorDto,
  EventIngestResponseDto,
  EventListResponseDto,
  EventRequestDto,
  TaskFilteredMetadataDto,
  TaskSearchedMetadataDto,
  TaskViewedMetadataDto,
} from "../openapi.dto";
import { ApiPageQueries, ApiStandardErrors } from "../openapi.decorators";

@UseGuards(AuthGuard)
@ApiTags("Events")
@ApiBearerAuth("access-token")
@ApiExtraModels(
  TaskFilteredMetadataDto,
  TaskSearchedMetadataDto,
  TaskViewedMetadataDto,
)
@Controller("events")
export class EventsController {
  private readonly rateWindows = new Map<
    string,
    { start: number; count: number }
  >();

  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Post()
  @ApiOperation({ summary: "Ingest an allowlisted frontend analytics event" })
  @ApiBody({
    type: EventRequestDto,
    description:
      "Actor identity is taken from the authenticated JWT; do not send actorId, raw search text, or entity content.",
  })
  @ApiCreatedResponse({ type: EventIngestResponseDto })
  @ApiStandardErrors({ unauthorized: true, badRequest: true })
  @ApiTooManyRequestsResponse({
    type: ApiErrorDto,
    description: "At most 60 frontend events per actor per minute.",
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorDto,
    description: "MongoDB did not persist the requested frontend event.",
  })
  async ingest(@CurrentActor() actor: Actor, @Body() rawBody: unknown) {
    const now = Date.now();
    let rate = this.rateWindows.get(actor.id);
    if (!rate || now - rate.start >= 60_000) {
      rate = { start: now, count: 0 };
      if (this.rateWindows.size >= 10_000) {
        for (const [key, value] of this.rateWindows)
          if (now - value.start >= 60_000) this.rateWindows.delete(key);
      }
      if (this.rateWindows.size >= 10_000)
        throw new HttpException(
          "Event rate limit is busy",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      this.rateWindows.set(actor.id, rate);
    }
    if (rate.count >= 60)
      throw new HttpException(
        "Event rate limit exceeded",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    rate.count += 1;
    const input = createFrontendEventInput(actor.id, rawBody);
    const persisted = await this.events.capture(input);
    if (!persisted)
      throw new ServiceUnavailableException("Event could not be stored");
    return { ok: true, eventId: input.eventId };
  }

  @Get()
  @ApiOperation({ summary: "List analytics events (admin only)" })
  @ApiPageQueries({
    sort: ["occurredAt", "eventName", "source", "actorId", "entityId"],
    defaultDirection: "desc",
  })
  @ApiQuery({
    name: "eventName",
    required: false,
    description: "Filter by a supported frontend or backend event name.",
  })
  @ApiQuery({ name: "source", required: false, enum: ["FRONTEND", "BACKEND"] })
  @ApiQuery({ name: "actorId", required: false, format: "uuid" })
  @ApiQuery({ name: "entityType", required: false, enum: ["TASK", "COMMENT"] })
  @ApiQuery({ name: "entityId", required: false, format: "uuid" })
  @ApiQuery({
    name: "from",
    required: false,
    type: String,
    format: "date-time",
  })
  @ApiQuery({ name: "to", required: false, type: String, format: "date-time" })
  @ApiOkResponse({ type: EventListResponseDto })
  @ApiStandardErrors({ unauthorized: true, forbidden: true, badRequest: true })
  list(
    @CurrentActor() actor: Actor,
    @Query() rawQuery: Record<string, string | undefined>,
  ) {
    assertEventAdmin(actor.role);
    return this.events.list(parseEventQuery(rawQuery));
  }
}
