/** Drops separators at either end and every second one of a pair. */
export function withoutStraySeparators(items) {
  const result = []
  for (const item of items) {
    if (item.separator && (result.length === 0 || result.at(-1).separator)) continue
    result.push(item)
  }
  if (result.at(-1)?.separator) result.pop()
  return result
}

/** The menu with `first` taken out of their places and put at the top, as a group of their own. */
export function withItemsFirst(items, first) {
  if (first.length === 0) return items
  const ids = new Set(first.map((item) => item.id))
  return withoutStraySeparators([
    ...first,
    { separator: true },
    ...items.filter((item) => !ids.has(item.id)),
  ])
}
