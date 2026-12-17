import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { Actor, AuthGuard, CurrentActor } from "../auth";
import { EmployeesService } from "./employees.service";

@UseGuards(AuthGuard)
@Controller("employees")
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  list(@Query() query: Record<string, string | undefined>) {
    return this.employees.list(query);
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.employees.get(id);
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: unknown) {
    return this.employees.create(actor, body);
  }
}
