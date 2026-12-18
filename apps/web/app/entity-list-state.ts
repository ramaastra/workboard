export type EntityListState = {
  search: string;
  filters: Record<string, string>;
  sort: string;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
  columns: string[];
};

export type EntityListConfig = {
  availableColumns: readonly string[];
  mandatoryColumn: string;
  filterKeys: readonly string[];
  sortKeys: readonly string[];
  defaultSort: string;
  defaultDirection: "asc" | "desc";
};

const pageSizes = [10, 20, 50];
const queryKeys = ["search", "filters", "sort", "direction", "page", "size"];

function parseObject(value: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function validColumns(value: unknown, config: EntityListConfig) {
  const optional = Array.isArray(value)
    ? config.availableColumns.filter(
        (column) => column !== config.mandatoryColumn && value.includes(column),
      )
    : config.availableColumns.filter(
        (column) => column !== config.mandatoryColumn,
      );
  return [config.mandatoryColumn, ...optional];
}

export function readEntityListState(
  search: string,
  savedPreferences: string | null,
  config: EntityListConfig,
): EntityListState {
  const params = new URLSearchParams(search);
  const saved = parseObject(savedPreferences);
  const filtersFromUrl = parseObject(params.get("filters"));
  const filters = Object.fromEntries(
    config.filterKeys.flatMap((key) => {
      const value = filtersFromUrl[key];
      return typeof value === "string" && value.length <= 200
        ? [[key, value]]
        : [];
    }),
  );
  const requestedSort = params.has("sort") ? params.get("sort") : saved.sort;
  const requestedDirection = params.has("direction")
    ? params.get("direction")
    : saved.direction;
  const requestedSize = Number(
    params.has("size") ? params.get("size") : saved.pageSize,
  );
  const requestedPage = Number(params.get("page") ?? 1);
  return {
    search: (params.get("search") ?? "").slice(0, 200),
    filters,
    sort:
      typeof requestedSort === "string" &&
      config.sortKeys.includes(requestedSort)
        ? requestedSort
        : config.defaultSort,
    direction:
      requestedDirection === "asc" || requestedDirection === "desc"
        ? requestedDirection
        : config.defaultDirection,
    page:
      Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    pageSize: pageSizes.includes(requestedSize) ? requestedSize : 20,
    columns: validColumns(saved.columns, config),
  };
}

export function serializeEntityListState(
  state: EntityListState,
  currentSearch: string,
  config: EntityListConfig,
) {
  const params = new URLSearchParams(currentSearch);
  for (const key of queryKeys) params.delete(key);
  if (state.search.trim()) params.set("search", state.search.trim());
  const filters = Object.fromEntries(
    config.filterKeys.flatMap((key) =>
      state.filters[key] ? [[key, state.filters[key]]] : [],
    ),
  );
  if (Object.keys(filters).length)
    params.set("filters", JSON.stringify(filters));
  if (state.sort !== config.defaultSort) params.set("sort", state.sort);
  if (state.direction !== config.defaultDirection)
    params.set("direction", state.direction);
  if (state.pageSize !== 20) params.set("size", String(state.pageSize));
  if (state.page > 1) params.set("page", String(state.page));
  return params.toString();
}

export function serializeEntityListPreferences(state: EntityListState) {
  return JSON.stringify({
    columns: state.columns,
    pageSize: state.pageSize,
    sort: state.sort,
    direction: state.direction,
  });
}
