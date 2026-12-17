import assert from "node:assert/strict";
import test from "node:test";
import { serializeListState } from "./list-state-url";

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
