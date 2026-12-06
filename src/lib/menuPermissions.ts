const normalizeMenuName = (name: string): string =>
  name.trim().toLocaleLowerCase().replace(/\s+/g, " ");

const menuNameAliases: Record<string, string[]> = {
  "purchase request": ["purchase request", "purchase requests"],
  "purchase requests": ["purchase request", "purchase requests"],
};

export function getAllowedMenuNames(user: unknown): string[] {
  if (typeof user !== "object" || user === null || !("allowedMenuNames" in user)) {
    return [];
  }

  const allowedMenuNames = user.allowedMenuNames;
  return Array.isArray(allowedMenuNames)
    ? allowedMenuNames.filter((name): name is string => typeof name === "string")
    : [];
}

export function hasMenuPermission(
  allowedMenuNames: string[],
  menuName: string,
): boolean {
  const normalizedName = normalizeMenuName(menuName);
  const acceptedNames = menuNameAliases[normalizedName] ?? [normalizedName];

  return allowedMenuNames.some((allowedName) =>
    acceptedNames.includes(normalizeMenuName(allowedName)),
  );
}
