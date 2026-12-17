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

// Contract with the auth module: its guard validates the request and sets request.user={id,role}.
export const CurrentTaskActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TaskActor =>
    context.switchToHttp().getRequest<{ user: TaskActor }>().user,
);

@UseGuards(AuthGuard)
@Controller()
export class TasksController {
  constructor(@Inject(TasksService) private readonly tasks: TasksService) {}
  @Get("tasks") list(
    @CurrentTaskActor() actor: TaskActor,
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.tasks.list(actor, query);
  }
  @Post("tasks") create(
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: Parameters<TasksService["create"]>[1],
  ) {
    return this.tasks.create(actor, body);
  }
  @Get("tasks/:id") get(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
  ) {
    return this.tasks.get(id, actor);
  }
  @Patch("tasks/:id") update(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number } & Parameters<TasksService["update"]>[3],
  ) {
    const { version, ...input } = body;
    return this.tasks.update(id, actor, version, input);
  }
  @Delete("tasks/:id") remove(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason?: string },
  ) {
    return this.tasks.remove(id, actor, body.version, body.reason);
  }
  @Post("tasks/:id/start") start(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number },
  ) {
    return this.tasks.workflow(id, actor, body.version, "start");
  }
  @Post("tasks/:id/submit") submit(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number },
  ) {
    return this.tasks.workflow(id, actor, body.version, "submit");
  }
  @Post("tasks/:id/approve") approve(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number },
  ) {
    return this.tasks.workflow(id, actor, body.version, "approve");
  }
  @Post("tasks/:id/reject") reject(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason: string },
  ) {
    return this.tasks.workflow(id, actor, body.version, "reject", body.reason);
  }
  @Post("tasks/:id/reopen") reopen(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason: string },
  ) {
    return this.tasks.workflow(id, actor, body.version, "reopen", body.reason);
  }
  @Post("tasks/:id/cancel") cancel(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { version: number; reason: string },
  ) {
    return this.tasks.workflow(id, actor, body.version, "cancel", body.reason);
  }
  @Get("tasks/:id/comments") comments(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
  ) {
    return this.tasks.comments(id, actor);
  }
  @Post("tasks/:id/comments") addComment(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { content: string },
  ) {
    return this.tasks.addComment(id, actor, body.content);
  }
  @Patch("comments/:id") editComment(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { content: string },
  ) {
    return this.tasks.editComment(id, actor, body.content);
  }
  @Get("tasks/:id/timeline") timeline(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
  ) {
    return this.tasks.timeline(id, actor);
  }
  @Get("categories") categories() {
    return this.tasks.categoriesList();
  }
  @Get("users") users() {
    return this.tasks.activeUsers();
  }
  @Post("categories") createCategory(
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { name: string },
  ) {
    return this.tasks.createCategory(actor, body.name);
  }
  @Patch("categories/:id") updateCategory(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
    @Body() body: { name: string },
  ) {
    return this.tasks.updateCategory(actor, id, body.name);
  }
  @Delete("categories/:id") deleteCategory(
    @Param("id") id: string,
    @CurrentTaskActor() actor: TaskActor,
  ) {
    return this.tasks.deleteCategory(actor, id);
  }
}
