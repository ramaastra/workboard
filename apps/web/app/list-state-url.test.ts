import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTaskListReturnUrl,
  serializeListState,
} from "./list-state-url";
import {
  readEntityListState,
  serializeEntityListState,
} from "./entity-list-state";

const defaults = {
  view: "All tasks",
  search: "",
  filters: [],
  sort: "default",
  direction: "default",
  size: 20,
  page: 1,
};

test("omits default list state from the URL", () => {
  assert.equal(serializeListState(defaults), "");
  assert.equal(serializeListState({ ...defaults, search: "  " }), "");
});

test("keeps non-default state and removes stale default parameters", () => {
  assert.equal(
    serializeListState(
      {
        ...defaults,
        search: "release",
        sort: "due",
        direction: "asc",
        size: 50,
        page: 3,
      },
      "view=All+tasks&filters=%5B%5D&page=1",
    ),
    "search=release&sort=due&direction=asc&size=50&page=3",
  );
});

test("accepts only task-list URLs as return locations", () => {
  assert.equal(
    normalizeTaskListReturnUrl("/tasks?sort=title&direction=asc"),
    "/tasks?sort=title&direction=asc",
  );
  assert.equal(normalizeTaskListReturnUrl("/tasks/123?sort=title"), "/tasks");
  assert.equal(
    normalizeTaskListReturnUrl("https://example.com/tasks"),
    "/tasks",
  );
  assert.equal(normalizeTaskListReturnUrl(null), "/tasks");
});

test("employee, category, and event URLs restore server list state", () => {
  const configs = [
    {
      availableColumns: ["Name", "Email", "Role", "Created date"],
      mandatoryColumn: "Name",
      filterKeys: ["role"],
      sortKeys: ["name", "createdAt"],
      defaultSort: "name",
      defaultDirection: "asc" as const,
    },
    {
      availableColumns: ["Category", "Task count", "Created date"],
      mandatoryColumn: "Category",
      filterKeys: ["usage"],
      sortKeys: ["name", "taskCount", "createdAt"],
      defaultSort: "name",
      defaultDirection: "asc" as const,
    },
    {
      availableColumns: [
        "Event",
        "Source",
        "Actor",
        "Entity",
        "Occurred",
        "Details",
      ],
      mandatoryColumn: "Event",
      filterKeys: [
        "eventName",
        "source",
        "actorId",
        "entityType",
        "from",
        "to",
      ],
      sortKeys: ["occurredAt", "eventName", "source"],
      defaultSort: "occurredAt",
      defaultDirection: "desc" as const,
    },
  ];
  const serializedFilters = JSON.stringify({ role: "EMPLOYEE" });
  const state = readEntityListState(
    `?search=Jordan&filters=${encodeURIComponent(serializedFilters)}&sort=createdAt&direction=desc&size=50&page=2`,
    JSON.stringify({
      columns: ["Email"],
      pageSize: 10,
      sort: "name",
      direction: "asc",
    }),
    configs[0],
  );
  assert.equal(state.search, "Jordan");
  assert.deepEqual(state.filters, { role: "EMPLOYEE" });
  assert.equal(state.page, 2);
  assert.equal(state.pageSize, 50);
  assert.equal(state.sort, "createdAt");
  assert.deepEqual(state.columns, ["Name", "Email"]);

  for (const config of configs) {
    const restored = readEntityListState(
      "?page=3&size=10&direction=asc",
      null,
      config,
    );
    assert.ok(restored.columns.includes(config.mandatoryColumn));
    assert.equal(restored.page, 3);
    assert.equal(restored.pageSize, 10);
    const url = serializeEntityListState(
      {
        ...restored,
        search: "query",
        filters: { [config.filterKeys[0]]: "filter" },
      },
      "",
      config,
    );
    assert.match(url, /search=query/);
    assert.match(url, /filters=/);
    assert.equal(
      readEntityListState(`?${url}`, null, config).filters[
        config.filterKeys[0]
      ],
      "filter",
    );
  }
});
