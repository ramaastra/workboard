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
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from "@nestjs/swagger";
import {
  InvitationAcceptanceRequestDto,
  InvitationCreatedDto,
  InvitationDto,
  InvitationPreviewDto,
  InvitationRequestDto,
  InvitationTokenRequestDto,
  UserSummaryDto,
} from "../openapi.dto";
import { ApiStandardErrors } from "../openapi.decorators";

@ApiTags("Invitations")
@Controller("invitations")
export class InvitationsController {
  constructor(
    @Inject(InvitationsService)
    private readonly invitations: InvitationsService,
  ) {}

  @UseGuards(AuthGuard)
  @Get()
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "List invitations and their lifecycle status (admin only)",
  })
  @ApiOkResponse({ type: [InvitationDto] })
  @ApiStandardErrors({ unauthorized: true, forbidden: true })
  list(@CurrentActor() actor: Actor) {
    return this.invitations.list(actor);
  }

  @UseGuards(AuthGuard)
  @Get(":id")
  @ApiBearerAuth("access-token")
  @ApiOperation({ summary: "Get an invitation by ID (admin only)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({ type: InvitationDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    notFound: true,
    badRequest: true,
  })
  get(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.invitations.get(actor, id);
  }

  @UseGuards(AuthGuard)
  @Post()
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Create an invitation and send its email (admin only)",
  })
  @ApiBody({ type: InvitationRequestDto })
  @ApiCreatedResponse({
    type: InvitationCreatedDto,
    description: "Token material is never returned.",
  })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    badRequest: true,
  })
  create(@CurrentActor() actor: Actor, @Body() body: unknown) {
    return this.invitations.create(actor, body);
  }

  @UseGuards(AuthGuard)
  @Post(":id/resend")
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Rotate and resend a pending invitation (admin only)",
  })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiCreatedResponse({
    type: InvitationCreatedDto,
    description:
      "Only safe invitee details and expiry are returned; the new raw token is emailed, never returned by the API.",
  })
  @ApiStandardErrors({ unauthorized: true, forbidden: true, badRequest: true })
  resend(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.invitations.resend(actor, id);
  }

  @UseGuards(AuthGuard)
  @Post(":id/revoke")
  @ApiBearerAuth("access-token")
  @ApiOperation({ summary: "Revoke a pending invitation (admin only)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiCreatedResponse({
    schema: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        revokedAt: { type: "string", format: "date-time" },
      },
    },
  })
  @ApiStandardErrors({ unauthorized: true, forbidden: true, badRequest: true })
  revoke(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.invitations.revoke(actor, id);
  }

  @Post("validate")
  @HttpCode(200)
  @ApiOperation({
    summary: "Validate an invitation token without consuming it",
  })
  @ApiBody({ type: InvitationTokenRequestDto })
  @ApiOkResponse({ type: InvitationPreviewDto })
  @ApiStandardErrors({ badRequest: true })
  validate(@Body() body: unknown) {
    return this.invitations.validate(body);
  }

  @Post("accept")
  @ApiOperation({
    summary: "Accept an invitation and create an employee account",
  })
  @ApiBody({ type: InvitationAcceptanceRequestDto })
  @ApiCreatedResponse({
    type: UserSummaryDto,
    description: "The employee projection contains no password or token data.",
  })
  @ApiStandardErrors({ badRequest: true, conflict: true })
  accept(@Body() body: unknown) {
    return this.invitations.accept(body);
  }
}
