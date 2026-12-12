// The list with the value added, or taken out if it was there.
export const toggled = <T>(list: readonly T[] = [], value: T) =>
  list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value]
