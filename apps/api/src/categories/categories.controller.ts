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
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import {
  CategoryDto,
  CategoryListResponseDto,
  CategoryRequestDto,
} from "../openapi.dto";
import { ApiPageQueries, ApiStandardErrors } from "../openapi.decorators";

@UseGuards(AuthGuard)
@ApiTags("Categories")
@ApiBearerAuth("access-token")
@ApiExtraModels(CategoryListResponseDto, CategoryDto)
@Controller("categories")
export class CategoriesController {
  constructor(
    @Inject(CategoriesService) private readonly categories: CategoriesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "List categories (optionally paginated and filtered)",
  })
  @ApiPageQueries({
    sort: ["name", "createdAt", "taskCount"],
    searchMaxLength: 100,
  })
  @ApiQuery({ name: "usage", required: false, enum: ["all", "used", "unused"] })
  @ApiOkResponse({
    description:
      "With list parameters returns a paginated result; without query parameters returns the legacy category array.",
    schema: {
      oneOf: [
        { type: "array", items: { $ref: "#/components/schemas/CategoryDto" } },
        { $ref: "#/components/schemas/CategoryListResponseDto" },
      ],
    },
  })
  @ApiStandardErrors({ unauthorized: true, unprocessable: true })
  list(@Query() query: Record<string, string | undefined>) {
    return this.categories.list(query);
  }

  @Post()
  @ApiOperation({ summary: "Create a category (admin only)" })
  @ApiBody({ type: CategoryRequestDto })
  @ApiCreatedResponse({ type: CategoryDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    unprocessable: true,
  })
  create(@CurrentActor() actor: Actor, @Body() body: { name?: unknown }) {
    return this.categories.create(actor, body?.name);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Rename a category (admin only)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiBody({ type: CategoryRequestDto })
  @ApiOkResponse({ type: CategoryDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  rename(
    @CurrentActor() actor: Actor,
    @Param("id") id: string,
    @Body() body: { name?: unknown },
  ) {
    return this.categories.rename(actor, id, body?.name);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete an unused category (admin only)" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({
    schema: {
      type: "object",
      properties: { id: { type: "string", format: "uuid" } },
    },
  })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    notFound: true,
    unprocessable: true,
  })
  remove(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.categories.delete(actor, id);
  }
}
