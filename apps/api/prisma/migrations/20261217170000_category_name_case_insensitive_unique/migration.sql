-- Category names are canonicalized by the API and must be unique regardless of case.
CREATE UNIQUE INDEX "Category_name_case_insensitive_key"
ON "Category" (lower(trim("name")));
