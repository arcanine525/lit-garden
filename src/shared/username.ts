export const usernamePattern = '[a-z0-9._]{3,30}';
const usernameRegex = new RegExp(`^${usernamePattern}$`);

export function isUsername(value: unknown): value is string {
  return typeof value === 'string' && usernameRegex.test(value);
}
