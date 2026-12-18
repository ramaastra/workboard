import assert from "node:assert/strict";
import test from "node:test";
import {
  employeeAssigneeOptions,
  normalizeSearchableSelectOptions,
} from "./searchable-select-options";

test("assignee options use employee IDs and distinguish duplicate names", () => {
  const options = employeeAssigneeOptions([
    { id: "employee-1", name: "Jordan Lee", email: "jordan.one@example.test" },
    { id: "employee-2", name: "Jordan Lee", email: "jordan.two@example.test" },
  ]);

  assert.deepEqual(
    options.map(({ key, value }) => ({ key, value })),
    [
      { key: "employee-1", value: "employee-1" },
      { key: "employee-2", value: "employee-2" },
    ],
  );
  assert.deepEqual(
    options.map((option) => option.label),
    [
      "Jordan Lee (jordan.one@example.test)",
      "Jordan Lee (jordan.two@example.test)",
    ],
  );
});

test("string options retain their label, value, and key", () => {
  assert.deepEqual(normalizeSearchableSelectOptions(["Design"]), [
    { key: "Design", value: "Design", label: "Design", searchText: "Design" },
  ]);
});
