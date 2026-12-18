import type { ListState } from "./task-controls";

export function buildTaskListQuery(
  state: ListState,
  categories: { id: string; name: string }[],
  search = state.search,
) {
  const query = new URLSearchParams({
    page: String(state.page),
    pageSize: String(state.size),
    view: state.view,
    sort:
      state.sort === "default"
        ? "createdAt"
        : state.sort === "due"
          ? "dueDate"
          : state.sort === "created"
            ? "createdAt"
            : state.sort,
    direction:
      state.direction === "default"
        ? state.sort === "default"
          ? "desc"
          : "asc"
        : state.direction,
  });
  if (search.trim()) query.set("search", search.trim());

  for (const condition of state.filters) {
    const values = condition.values;
    if (condition.field === "status") {
      const statuses = values.filter((value) => value !== "Overdue");
      if (statuses.length)
        query.set(
          "status",
          statuses
            .map((value) => value.toUpperCase().replaceAll(" ", "_"))
            .join(","),
        );
      if (values.includes("Overdue")) query.set("overdue", "true");
    } else if (condition.field === "priority") {
      query.set(
        "priority",
        values.map((value) => value.toUpperCase()).join(","),
      );
    } else if (condition.field === "category") {
      const categoryIds = values.flatMap((name) => {
        const category = categories.find((item) => item.name === name);
        return category ? [category.id] : [];
      });
      if (categoryIds.length) query.set("categoryIds", categoryIds.join(","));
    } else if (condition.field === "assignee") {
      query.set("assigneeNames", JSON.stringify(values));
    } else if (condition.field === "creator") {
      query.set("creatorNames", JSON.stringify(values));
    } else if (condition.field === "title") {
      query.set("title", values[0]);
    } else if (condition.field === "due") {
      query.set("dueOperator", condition.operator);
      query.set("dueDate", values[0]);
    } else if (condition.field === "dueFrom") {
      query.set("dueFrom", values[0]);
    } else if (condition.field === "dueTo") {
      query.set("dueTo", values[0]);
    } else if (condition.field === "createdFrom") {
      query.set("createdFrom", values[0]);
    } else if (condition.field === "createdTo") {
      query.set("createdTo", values[0]);
    }
  }
  return query;
}
