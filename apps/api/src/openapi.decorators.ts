import { applyDecorators } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiQuery,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { ApiErrorDto } from "./openapi.dto";

export function ApiStandardErrors(
  options: {
    badRequest?: boolean;
    conflict?: boolean;
    forbidden?: boolean;
    notFound?: boolean;
    unauthorized?: boolean;
    unprocessable?: boolean;
  } = {},
) {
  return applyDecorators(
    ...(options.badRequest
      ? [ApiBadRequestResponse({ type: ApiErrorDto })]
      : []),
    ...(options.conflict ? [ApiConflictResponse({ type: ApiErrorDto })] : []),
    ...(options.forbidden ? [ApiForbiddenResponse({ type: ApiErrorDto })] : []),
    ...(options.notFound ? [ApiNotFoundResponse({ type: ApiErrorDto })] : []),
    ...(options.unauthorized
      ? [ApiUnauthorizedResponse({ type: ApiErrorDto })]
      : []),
    ...(options.unprocessable
      ? [ApiUnprocessableEntityResponse({ type: ApiErrorDto })]
      : []),
  );
}

export function ApiPageQueries(options: {
  sort: string[];
  searchMaxLength?: number;
  defaultDirection?: "asc" | "desc";
}) {
  return applyDecorators(
    ApiQuery({
      name: "page",
      required: false,
      type: Number,
      minimum: 1,
      default: 1,
    }),
    ApiQuery({
      name: "pageSize",
      required: false,
      type: Number,
      minimum: 1,
      maximum: 100,
      default: 20,
    }),
    ApiQuery({
      name: "search",
      required: false,
      maxLength: options.searchMaxLength ?? 200,
    }),
    ApiQuery({
      name: "sort",
      required: false,
      enum: options.sort,
      default: options.sort[0],
    }),
    ApiQuery({
      name: "direction",
      required: false,
      enum: ["asc", "desc"],
      default: options.defaultDirection ?? "asc",
    }),
  );
}
