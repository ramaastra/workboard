import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { Actor, AuthGuard, CurrentActor } from "../auth";
import { InvitationsService } from "./invitations.service";

@Controller("invitations")
export class InvitationsController {
  constructor(
    @Inject(InvitationsService)
    private readonly invitations: InvitationsService,
  ) {}

  @UseGuards(AuthGuard)
  @Get()
  list(@CurrentActor() actor: Actor) {
    return this.invitations.list(actor);
  }

  @UseGuards(AuthGuard)
  @Get(":id")
  get(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.invitations.get(actor, id);
  }

  @UseGuards(AuthGuard)
  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: unknown) {
    return this.invitations.create(actor, body);
  }

  @UseGuards(AuthGuard)
  @Post(":id/resend")
  resend(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.invitations.resend(actor, id);
  }

  @UseGuards(AuthGuard)
  @Post(":id/revoke")
  revoke(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.invitations.revoke(actor, id);
  }

  @Post("validate")
  @HttpCode(200)
  validate(@Body() body: unknown) {
    return this.invitations.validate(body);
  }

  @Post("accept")
  accept(@Body() body: unknown) {
    return this.invitations.accept(body);
  }
}
