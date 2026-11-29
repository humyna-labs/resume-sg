// The key guard: no text that is saved or sent may hold something that looks like an API key, or the current key.
const KEY_LIKE = /sk-ant-[A-Za-z0-9_-]{20,}/;
/** From this length on, the current key is also searched as a substring; a shorter key is compared for equality. */
export const SUBSTRING_MIN = 20;

/** True when the text looks like an API key, or holds the current key (see SUBSTRING_MIN). An empty key is never checked. */
export function holdsKey(text: string, key: string): boolean {
  if (KEY_LIKE.test(text)) return true;
  if (key === "") return false;
  return key.length >= SUBSTRING_MIN ? text.includes(key) : text === key;
}

/** True when any string anywhere in the value (object keys are not strings of the value) holds a key. */
export function valueHoldsKey(value: unknown, key: string): boolean {
  if (typeof value === "string") return holdsKey(value, key);
  if (Array.isArray(value)) return value.some((x) => valueHoldsKey(x, key));
  if (typeof value === "object" && value !== null) return Object.values(value).some((x) => valueHoldsKey(x, key));
  return false;
}
