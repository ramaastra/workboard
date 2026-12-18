import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { Actor, AuthGuard, CurrentActor } from "../auth";
import { CategoriesService } from "./categories.service";

@UseGuards(AuthGuard)
@Controller("categories")
export class CategoriesController {
  constructor(
    @Inject(CategoriesService) private readonly categories: CategoriesService,
  ) {}

  @Get()
  list(@Query() query: Record<string, string | undefined>) {
    return this.categories.list(query);
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: { name?: unknown }) {
    return this.categories.create(actor, body?.name);
  }

  @Patch(":id")
  rename(
    @CurrentActor() actor: Actor,
    @Param("id") id: string,
    @Body() body: { name?: unknown },
  ) {
    return this.categories.rename(actor, id, body?.name);
  }

  @Delete(":id")
  remove(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.categories.delete(actor, id);
  }
}
