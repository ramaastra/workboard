import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { Actor, AuthGuard, CurrentActor } from "../auth";
import { EmployeesService } from "./employees.service";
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
  EmployeeCreateRequestDto,
  EmployeeDto,
  EmployeeListResponseDto,
  EmployeeManagementListResponseDto,
} from "../openapi.dto";
import { ApiPageQueries, ApiStandardErrors } from "../openapi.decorators";

@UseGuards(AuthGuard)
@ApiTags("Employees")
@ApiBearerAuth("access-token")
@Controller("employees")
export class EmployeesController {
  constructor(
    @Inject(EmployeesService) private readonly employees: EmployeesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "List active employees for directory and assignment selection",
  })
  @ApiPageQueries({
    sort: ["name", "email", "role", "createdAt"],
    searchMaxLength: 200,
  })
  @ApiQuery({ name: "role", required: false, enum: ["ADMIN", "EMPLOYEE"] })
  @ApiQuery({ name: "status", required: false, enum: ["ACTIVE"] })
  @ApiOkResponse({ type: EmployeeListResponseDto })
  @ApiStandardErrors({ unauthorized: true, unprocessable: true })
  list(@Query() query: Record<string, string | undefined>) {
    return this.employees.list(query);
  }

  @Get("management")
  @ApiOperation({
    summary: "List employees and pending invitations (admin only)",
  })
  @ApiPageQueries({
    sort: ["name", "email", "role", "createdAt"],
    searchMaxLength: 200,
  })
  @ApiQuery({ name: "role", required: false, enum: ["ADMIN", "EMPLOYEE"] })
  @ApiQuery({
    name: "status",
    required: false,
    enum: ["ACTIVE", "INVITED", "EXPIRED"],
  })
  @ApiOkResponse({ type: EmployeeManagementListResponseDto })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    unprocessable: true,
  })
  listManagement(
    @CurrentActor() actor: Actor,
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.employees.listManagement(actor, query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get an active employee by ID" })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({ type: EmployeeDto })
  @ApiStandardErrors({
    unauthorized: true,
    notFound: true,
    unprocessable: true,
  })
  get(@Param("id") id: string) {
    return this.employees.get(id);
  }

  @Post()
  @ApiOperation({ summary: "Create an active employee account (admin only)" })
  @ApiBody({ type: EmployeeCreateRequestDto })
  @ApiCreatedResponse({
    type: EmployeeDto,
    description: "Password and password hash are never returned.",
  })
  @ApiStandardErrors({
    unauthorized: true,
    forbidden: true,
    conflict: true,
    unprocessable: true,
  })
  create(@CurrentActor() actor: Actor, @Body() body: unknown) {
    return this.employees.create(actor, body);
  }
}
