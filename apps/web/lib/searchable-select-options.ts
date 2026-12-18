export type SearchableSelectOption = {
  key: string;
  value: string;
  label: string;
  searchText?: string;
};

export type SearchableSelectOptionInput = string | SearchableSelectOption;

export type EmployeeOptionSource = {
  id: string;
  name: string;
  email?: string;
};

export function normalizeSearchableSelectOptions(
  options: SearchableSelectOptionInput[],
): SearchableSelectOption[] {
  return options.map((option) =>
    typeof option === "string"
      ? { key: option, value: option, label: option, searchText: option }
      : option,
  );
}

export function employeeAssigneeOptions(
  employees: EmployeeOptionSource[],
  currentAssignee?: EmployeeOptionSource,
): SearchableSelectOption[] {
  const employeesWithCurrent =
    currentAssignee &&
    !employees.some((employee) => employee.id === currentAssignee.id)
      ? [...employees, currentAssignee]
      : employees;
  const nameCounts = new Map<string, number>();
  for (const employee of employeesWithCurrent) {
    const normalizedName = employee.name.trim().toLocaleLowerCase();
    nameCounts.set(normalizedName, (nameCounts.get(normalizedName) ?? 0) + 1);
  }

  return employeesWithCurrent.map((employee) => {
    const duplicateName =
      (nameCounts.get(employee.name.trim().toLocaleLowerCase()) ?? 0) > 1;
    return {
      key: employee.id,
      value: employee.id,
      label:
        duplicateName && employee.email
          ? `${employee.name} (${employee.email})`
          : employee.name,
      searchText: `${employee.name} ${employee.email ?? ""}`,
    };
  });
}
