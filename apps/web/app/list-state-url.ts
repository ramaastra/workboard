export type UrlListState = {
  view: string;
  search: string;
  filters: unknown[];
  sort: string;
  direction: string;
  size: number;
  page: number;
};

const ownedKeys = [
  "view",
  "search",
  "filters",
  "sort",
  "direction",
  "size",
  "page",
];

export function serializeListState(state: UrlListState, currentSearch = "") {
  const params = new URLSearchParams(currentSearch);
  for (const key of ownedKeys) params.delete(key);
  if (state.view !== "All tasks") params.set("view", state.view);
  if (state.search.trim()) params.set("search", state.search);
  if (state.filters.length)
    params.set("filters", JSON.stringify(state.filters));
  if (state.sort !== "default") params.set("sort", state.sort);
  if (state.direction !== "default") params.set("direction", state.direction);
  if (state.size !== 20) params.set("size", String(state.size));
  if (state.page > 1) params.set("page", String(state.page));
  return params.toString();
}
