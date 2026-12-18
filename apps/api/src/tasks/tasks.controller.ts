import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  Inject,
} from "@nestjs/common";
import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { TaskActor } from "./task-policy";
import { AuthGuard } from "../auth";
import { TasksService } from "./tasks.service";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import {
  CommentDto,
  CommentRequestDto,
  ActiveUserDto,
  DeletedTaskDto,
  RequiredReasonRequestDto,
  TaskCreateRequestDto,
  TaskDto,
  TaskListResponseDto,
  TaskUpdateRequestDto,
  TimelineEntryDto,
  VersionRequestDto,
} from "../openapi.dto";
import { ApiPageQueries, ApiStandardErrors } from "../openapi.decorators";

// Contract with the auth module: its guard validates the request and sets request.user={id,role}.
export const CurrentTaskActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TaskActor =>
    context.switchToHttp().getRequest<{ user: TaskActor }>().user,
);

@UseGuards(AuthGuard)
@ApiTags("Tasks")
@ApiBearerAuth("access-token")
@Controller()
export class TasksController {
  constructor(@Inject(TasksService) private readonly tasks: TasksService) {}
  @Get("tasks")
  @ApiOperation({ summary: "List tasks visible to the current user" })
  @ApiPageQueries({
    sort: [
      "createdAt",
      "dueDate",
      "priority",
      "title",
      "status",
      "assignee",
      "creator",
    ],
    defaultDirection: "desc",
  })
  @ApiQuery({
    name: "view",
    required: false,
    enum: [
      "All tasks",
      "Assigned to me",
      "Created by me",
      "Awaiting review",
      "Overdue",
      "All company tasks",
    ],
  })
  @ApiQuery({
    name: "status",
    required: false,
    description: "Comma-separated task statuses.",
  })
  @ApiQuery({
    name: "priority",
    required: false,
    description: "Comma-separated priorities.",
  })
  @ApiQuery({
    name: "categoryIds",
    required: false,
    description: "Comma-separated category UUIDs; matching uses OR semantics.",
  })
  @ApiQuery({ name: "assigneeId", required: false, format: "uuid" })
  @ApiQuery({ name: "creatorId", required: false, format: "uuid" })
  @ApiQuery({
    name: "assigneeNames",
    required: false,
    description: "JSON array of up to 20 assignee names.",
  })
  @ApiQuery({
    name: "creatorNames",
    required: false,
    description: "JSON array of up to 20 creator names.",
  })
  @ApiQuery({ name: "title", required: false, maxLength: 150 })
  @ApiQuery({
    name: "dueOperator",
    required: false,
    enum: ["on", "before", "after"],
  })
  @ApiQuery({ name: "dueDate", required: false, type: String, format: "date" })
  @ApiQuery({ name: "dueFrom", required: false, type: String, format: "date" })
  @ApiQuery({ name: "dueTo", required: false, type: String, format: "date" })
  @ApiQuery({
    name: "createdFrom",
    required: false,
    type: String,
    format: "date",
  })
  @ApiQuery({
    name: "createdTo",
    required: false,
    type: String,
    format: "date",
  })
  @ApiQuery({ name: "overdue", required: false, enum: ["true", "false"] })
  @ApiOkResponse({ type: TaskListResponseDto })
  @ApiStandardErrors({ unauthorized: true, unprocessable: true })
  list(
    @CurrentTaskActor() actor: TaskActor,
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.tasks.list(actor, query);
  }
  @Post("tasks")
  @ApiOperation({ summary: "Create a task" })
  @ApiBody({ type: TaskCreateRequestDto })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    unprocessable: true,
  })
  create(
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: Parameters<TasksService["create"]>[1],
  ) {
    return this.tasks.create(actor, body);
  }
  @Get("tasks/:id")
  @ApiOperation({ summary: "Get a task visible to the current user" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({ type: TaskDto })
  @ApiStandardErrors({ unauthorized: true, forbidden: true, notFound: true })
  get(@Param("id") id: string, @CurrentTaskActor() actor: TaskActor) {
    return this.tasks.get(id, actor);
  }
  @Patch("tasks/:id")
  @ApiOperation({ summary: "Update a task using optimistic concurrency" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: TaskUpdateRequestDto })
  @ApiOkResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  update(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number } & Parameters<TasksService["update"]>[3],
  ) {
    const { version, ...input } = body;
    return this.tasks.update(id, actor, version, input);
  }
  @Delete("tasks/:id")
  @ApiOperation({ summary: "Soft-delete a task using optimistic concurrency" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: VersionRequestDto })
  @ApiOkResponse({ type: DeletedTaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
  })
  remove(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason?: string },
  ) {
    return this.tasks.remove(id, actor, body.version, body.reason);
  }
  @Post("tasks/:id/start")
  @ApiOperation({ summary: "Start a task (TODO to IN_PROGRESS)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: VersionRequestDto })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
  })
  start(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number },
  ) {
    return this.tasks.workflow(id, actor, body.version, "start");
  }
  @Post("tasks/:id/submit")
  @ApiOperation({
    summary: "Submit a task for review (IN_PROGRESS to IN_REVIEW)",
  })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: VersionRequestDto })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
  })
  submit(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number },
  ) {
    return this.tasks.workflow(id, actor, body.version, "submit");
  }
  @Post("tasks/:id/approve")
  @ApiOperation({ summary: "Approve a task (IN_REVIEW to DONE)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: VersionRequestDto })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
  })
  approve(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number },
  ) {
    return this.tasks.workflow(id, actor, body.version, "approve");
  }
  @Post("tasks/:id/reject")
  @ApiOperation({ summary: "Reject a task (IN_REVIEW to IN_PROGRESS)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: RequiredReasonRequestDto })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  reject(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason: string },
  ) {
    return this.tasks.workflow(id, actor, body.version, "reject", body.reason);
  }
  @Post("tasks/:id/reopen")
  @ApiOperation({ summary: "Reopen a completed task (DONE to IN_PROGRESS)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: RequiredReasonRequestDto })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  reopen(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason: string },
  ) {
    return this.tasks.workflow(id, actor, body.version, "reopen", body.reason);
  }
  @Post("tasks/:id/cancel")
  @ApiOperation({ summary: "Cancel a task" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: RequiredReasonRequestDto })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  cancel(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason: string },
  ) {
    return this.tasks.workflow(id, actor, body.version, "cancel", body.reason);
  }
  @Get("tasks/:id/comments")
  @ApiOperation({ summary: "List comments on a visible task" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({ type: [CommentDto] })
  @ApiStandardErrors({ unauthorized: true, forbidden: true, notFound: true })
  comments(@Param("id") id: string, @CurrentTaskActor() actor: TaskActor) {
    return this.tasks.comments(id, actor);
  }
  @Post("tasks/:id/comments")
  @ApiOperation({ summary: "Add a comment to a visible task" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: CommentRequestDto })
  @ApiCreatedResponse({ type: CommentDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  addComment(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { content: string },
  ) {
    return this.tasks.addComment(id, actor, body.content);
  }
  @Patch("comments/:id")
  @ApiOperation({
    summary: "Edit an authored comment within the 15-minute edit window",
  })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: CommentRequestDto })
  @ApiOkResponse({ type: CommentDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  editComment(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { content: string },
  ) {
    return this.tasks.editComment(id, actor, body.content);
  }
  @Get("tasks/:id/timeline")
  @ApiOperation({ summary: "Get comments and task audit history" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({ type: [TimelineEntryDto] })
  @ApiStandardErrors({ unauthorized: true, forbidden: true, notFound: true })
  timeline(@Param("id") id: string, @CurrentTaskActor() actor: TaskActor) {
    return this.tasks.timeline(id, actor);
  }
  @Get("users")
  @ApiOperation({ summary: "List active users available for task assignment" })
  @ApiOkResponse({ type: [ActiveUserDto] })
  @ApiStandardErrors({ unauthorized: true })
  users() {
    return this.tasks.activeUsers();
  }
}
