// US phone numbers, shown and stored as (870) 423-2037.

function digits(value: string) {
  const all = value.replace(/\D/g, "");
  return all.length === 11 && all.startsWith("1") ? all.slice(1) : all;
}

/** Formats as the user types; never adds characters beyond the digits entered. */
export function formatPhoneInput(value: string) {
  const d = digits(value).slice(0, 10);
  if (d.length === 0) return "";
  if (d.length <= 3) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Returns the formatted number, or null unless it is a complete 10-digit US number. */
export function normalizePhone(value: string) {
  const d = digits(value);
  return d.length === 10 ? formatPhoneInput(d) : null;
}

/** For display: formats complete numbers and leaves anything else as entered. */
export function displayPhone(value: string) {
  return normalizePhone(value) ?? value;
}
