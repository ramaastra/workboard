import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class ApiErrorDto {
  @ApiProperty() statusCode!: number;
  @ApiProperty({
    oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
  })
  message!: string | string[];
  @ApiPropertyOptional() error?: string;
}

export class PageMetaDto {
  @ApiProperty({ minimum: 1 }) page!: number;
  @ApiProperty({ minimum: 1, maximum: 100 }) pageSize!: number;
  @ApiProperty({ minimum: 0 }) totalItems!: number;
  @ApiProperty({ minimum: 0 }) totalPages!: number;
}

export class UserSummaryDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ format: "email" }) email!: string;
  @ApiProperty({ enum: ["ADMIN", "EMPLOYEE"] }) role!: string;
}

export class LoginRequestDto {
  @ApiProperty({ format: "email" }) email!: string;
  @ApiProperty({ minLength: 1, writeOnly: true }) password!: string;
}

export class LoginResponseDto {
  @ApiProperty({ description: "Short-lived JWT for direct API clients." })
  accessToken!: string;
  @ApiProperty({ type: UserSummaryDto }) user!: UserSummaryDto;
}

export class TaskCategoryDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
}

export class TaskCategoryRelationDto {
  @ApiProperty({ format: "uuid" }) taskId!: string;
  @ApiProperty({ format: "uuid" }) categoryId!: string;
  @ApiProperty({ type: TaskCategoryDto }) category!: TaskCategoryDto;
}

export class TaskDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ minLength: 3, maxLength: 150 }) title!: string;
  @ApiProperty({ maxLength: 5000 }) description!: string;
  @ApiProperty({ format: "uuid" }) creatorId!: string;
  @ApiProperty({ format: "uuid" }) assigneeId!: string;
  @ApiProperty({
    enum: ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "CANCELLED"],
  })
  status!: string;
  @ApiProperty({ enum: ["LOW", "MEDIUM", "HIGH"] }) priority!: string;
  @ApiProperty({
    type: "string",
    format: "date-time",
    nullable: true,
    description: "Date-only database value serialized as an ISO timestamp.",
  })
  dueDate!: string | null;
  @ApiProperty({ minimum: 1 }) version!: number;
  @ApiProperty({ type: "string", format: "date-time", nullable: true })
  deletedAt!: string | null;
  @ApiProperty({ type: "string", format: "date-time" }) createdAt!: string;
  @ApiProperty({ type: "string", format: "date-time" }) updatedAt!: string;
  @ApiProperty({ type: UserSummaryDto }) creator!: UserSummaryDto;
  @ApiProperty({ type: UserSummaryDto }) assignee!: UserSummaryDto;
  @ApiProperty({ type: [TaskCategoryRelationDto] })
  categories!: TaskCategoryRelationDto[];
}

export class TaskCreateRequestDto {
  @ApiProperty({ minLength: 3, maxLength: 150 }) title!: string;
  @ApiProperty({ minLength: 1, maxLength: 5000 }) description!: string;
  @ApiProperty({ format: "uuid" }) assigneeId!: string;
  @ApiPropertyOptional({ enum: ["LOW", "MEDIUM", "HIGH"], default: "MEDIUM" })
  priority?: string;
  @ApiPropertyOptional({
    type: "string",
    format: "date",
    nullable: true,
    description: "Optional calendar date; defaults to null.",
  })
  dueDate?: string | null;
  @ApiProperty({
    type: [String],
    items: { format: "uuid" },
    minItems: 1,
    maxItems: 5,
  })
  categoryIds!: string[];
}

export class TaskUpdateRequestDto {
  @ApiProperty({ minimum: 1, description: "Optimistic concurrency version." })
  version!: number;
  @ApiPropertyOptional({ minLength: 3, maxLength: 150 }) title?: string;
  @ApiPropertyOptional({ minLength: 1, maxLength: 5000 }) description?: string;
  @ApiPropertyOptional({ format: "uuid" }) assigneeId?: string;
  @ApiPropertyOptional({ enum: ["LOW", "MEDIUM", "HIGH"] }) priority?: string;
  @ApiPropertyOptional({ type: "string", format: "date", nullable: true })
  dueDate?: string | null;
  @ApiPropertyOptional({
    type: [String],
    items: { format: "uuid" },
    minItems: 1,
    maxItems: 5,
  })
  categoryIds?: string[];
}

export class VersionRequestDto {
  @ApiProperty({ minimum: 1 }) version!: number;
  @ApiPropertyOptional({ minLength: 5, maxLength: 1000 }) reason?: string;
}

export class RequiredReasonRequestDto {
  @ApiProperty({ minimum: 1 }) version!: number;
  @ApiProperty({ minLength: 5, maxLength: 1000 }) reason!: string;
}

export class CommentRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 }) content!: string;
}

export class CommentDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ format: "uuid" }) taskId!: string;
  @ApiProperty({ format: "uuid" }) authorId!: string;
  @ApiProperty({ maxLength: 2000 }) content!: string;
  @ApiProperty({ type: "string", format: "date-time", nullable: true })
  editedAt!: string | null;
  @ApiProperty({ type: "string", format: "date-time" }) createdAt!: string;
  @ApiPropertyOptional({ type: "string", format: "date-time" })
  updatedAt?: string;
  @ApiPropertyOptional({
    type: "object",
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
    },
  })
  author?: { id: string; name: string };
}

export class TimelineEntryDto {
  @ApiProperty({ enum: ["comment", "audit"] }) kind!: string;
  @ApiProperty({ type: "string", format: "date-time" }) at!: string;
  @ApiProperty({
    type: "object",
    additionalProperties: true,
    description: "Comment or redacted task audit entry.",
  })
  item!: Record<string, unknown>;
}

export class CategoryDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: "string", format: "date-time" }) createdAt!: string;
  @ApiProperty({ type: "string", format: "date-time" }) updatedAt!: string;
  @ApiPropertyOptional({ minimum: 0 }) taskCount?: number;
}

export class CategoryRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 100 }) name!: string;
}

export class EmployeeDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ format: "email" }) email!: string;
  @ApiProperty({ enum: ["ADMIN", "EMPLOYEE"] }) role!: string;
  @ApiPropertyOptional({ enum: ["ACTIVE", "INVITED", "EXPIRED"] })
  status?: string;
  @ApiProperty({ type: "string", format: "date-time" }) createdAt!: string;
}

export class EmployeeCreateRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 150 }) name!: string;
  @ApiProperty({ format: "email", maxLength: 320 }) email!: string;
  @ApiProperty({ minLength: 15, maxLength: 256, writeOnly: true })
  password!: string;
}

export class EmployeeManagementEntryDto extends EmployeeDto {
  @ApiProperty({ enum: ["employee", "invitation"] }) recordType!: string;
  @ApiProperty({ type: "string", format: "date-time", nullable: true })
  expiresAt!: string | null;
}

export class InvitationRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 150 }) name!: string;
  @ApiProperty({ format: "email", maxLength: 320 }) email!: string;
}

export class InvitationTokenRequestDto {
  @ApiProperty({ minLength: 43, maxLength: 43, writeOnly: true })
  token!: string;
}

export class InvitationAcceptanceRequestDto extends InvitationTokenRequestDto {
  @ApiProperty({ minLength: 15, maxLength: 256, writeOnly: true })
  password!: string;
}

export class InvitationDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ format: "email" }) email!: string;
  @ApiProperty({ enum: ["pending", "accepted", "revoked", "expired"] })
  status!: string;
  @ApiProperty({ type: "string", format: "date-time" }) expiresAt!: string;
  @ApiProperty({ type: "string", format: "date-time", nullable: true })
  acceptedAt!: string | null;
  @ApiProperty({ type: "string", format: "date-time", nullable: true })
  revokedAt!: string | null;
  @ApiProperty({ type: "string", format: "date-time" }) createdAt!: string;
}

export class InvitationPreviewDto {
  @ApiProperty() name!: string;
  @ApiProperty({ format: "email" }) email!: string;
  @ApiProperty({ type: "string", format: "date-time" }) expiresAt!: string;
}

export class InvitationCreatedDto extends InvitationPreviewDto {
  @ApiProperty({ format: "uuid" }) id!: string;
}

export class ActiveUserDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ format: "email" }) email!: string;
}

export class TaskViewedMetadataDto {
  @ApiPropertyOptional({ enum: ["TASK_LIST", "DIRECT_LINK", "OTHER"] })
  entryPoint?: string;
  @ApiPropertyOptional({
    enum: [
      "ALL_TASKS",
      "ASSIGNED_TO_ME",
      "CREATED_BY_ME",
      "AWAITING_REVIEW",
      "OVERDUE",
      "ALL_COMPANY_TASKS",
    ],
  })
  selectedView?: string;
}

export class TaskSearchedMetadataDto {
  @ApiProperty({ minimum: 0, maximum: 200 }) searchLength!: number;
  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000_000 })
  matchedCount?: number;
  @ApiPropertyOptional({ type: [String], maxItems: 8 })
  activeFilters?: string[];
  @ApiPropertyOptional({
    enum: [
      "ALL_TASKS",
      "ASSIGNED_TO_ME",
      "CREATED_BY_ME",
      "AWAITING_REVIEW",
      "OVERDUE",
      "ALL_COMPANY_TASKS",
    ],
  })
  selectedView?: string;
}

export class TaskFilteredMetadataDto {
  @ApiProperty({ type: [String], maxItems: 8 }) activeFilters!: string[];
  @ApiProperty({ minimum: 0, maximum: 8 }) filterCount!: number;
  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000_000 })
  matchedCount?: number;
}

export class EventRequestDto {
  @ApiProperty({ format: "uuid" }) eventId!: string;
  @ApiProperty({ enum: [1] }) schemaVersion!: number;
  @ApiProperty({ enum: ["task.viewed", "task.searched", "task.filtered"] })
  eventName!: string;
  @ApiPropertyOptional({ enum: ["TASK", "COMMENT"] }) entityType?: string;
  @ApiPropertyOptional({ format: "uuid" }) entityId?: string;
  @ApiProperty({
    anyOf: [
      { $ref: "#/components/schemas/TaskViewedMetadataDto" },
      { $ref: "#/components/schemas/TaskSearchedMetadataDto" },
      { $ref: "#/components/schemas/TaskFilteredMetadataDto" },
    ],
    description:
      "Choose the metadata object matching eventName. Raw search text and entity content are not accepted.",
  })
  metadata!: Record<string, unknown>;
  @ApiProperty({ type: "string", format: "date-time" }) occurredAt!: string;
}

export class EventDto {
  @ApiProperty({ format: "uuid" }) eventId!: string;
  @ApiProperty({ enum: [1] }) schemaVersion!: number;
  @ApiProperty() eventName!: string;
  @ApiProperty({ enum: ["FRONTEND", "BACKEND"] }) source!: string;
  @ApiProperty({ format: "uuid" }) actorId!: string;
  @ApiPropertyOptional({ enum: ["TASK", "COMMENT"] }) entityType?: string;
  @ApiPropertyOptional({ format: "uuid" }) entityId?: string;
  @ApiProperty({
    type: "object",
    additionalProperties: true,
    description:
      "Bounded allowlisted analytics metadata; excludes raw task/comment content.",
  })
  metadata!: Record<string, unknown>;
  @ApiProperty({ type: "string", format: "date-time" }) occurredAt!: string;
  @ApiProperty({ type: "string", format: "date-time" }) receivedAt!: string;
  @ApiPropertyOptional() actorName?: string;
  @ApiPropertyOptional() actorHref?: string;
  @ApiPropertyOptional() entityName?: string;
  @ApiPropertyOptional() entityHref?: string;
}

export class HealthDto {
  @ApiProperty({ enum: ["ok", "degraded", "unavailable"] }) status!: string;
  @ApiPropertyOptional({
    type: "object",
    properties: {
      postgres: { type: "string", enum: ["up", "down"] },
      mongo: { type: "string", enum: ["up", "down"] },
    },
  })
  checks?: { postgres: string; mongo: string };
}

export class OkDto {
  @ApiProperty() ok!: boolean;
}

export class EventIngestResponseDto extends OkDto {
  @ApiProperty({ format: "uuid" }) eventId!: string;
}

export class DeletedTaskDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ type: "string", format: "date-time" }) deletedAt!: string;
}

export class EventListResponseDto {
  @ApiProperty({ type: [EventDto] }) data!: EventDto[];
  @ApiProperty({ type: PageMetaDto }) meta!: PageMetaDto;
}

export class TaskListResponseDto {
  @ApiProperty({ type: [TaskDto] }) data!: TaskDto[];
  @ApiProperty({ type: PageMetaDto }) meta!: PageMetaDto;
}

export class EmployeeListResponseDto {
  @ApiProperty({ type: [EmployeeDto] }) data!: EmployeeDto[];
  @ApiProperty({ type: PageMetaDto }) meta!: PageMetaDto;
}

export class EmployeeManagementListResponseDto {
  @ApiProperty({ type: [EmployeeManagementEntryDto] })
  data!: EmployeeManagementEntryDto[];
  @ApiProperty({ type: PageMetaDto }) meta!: PageMetaDto;
}

export class CategoryListResponseDto {
  @ApiProperty({ type: [CategoryDto] }) data!: CategoryDto[];
  @ApiProperty({ type: PageMetaDto }) meta!: PageMetaDto;
}
