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

@UseGuards(AuthGuard)
@Controller("events")
export class EventsController {
  private readonly rateWindows = new Map<
    string,
    { start: number; count: number }
  >();

  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Post()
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
  list(
    @CurrentActor() actor: Actor,
    @Query() rawQuery: Record<string, string | undefined>,
  ) {
    assertEventAdmin(actor.role);
    return this.events.list(parseEventQuery(rawQuery));
  }
}
