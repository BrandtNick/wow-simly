// Runs fn over list with at most `limit` calls in flight; results keep list order.
export const mapLimit = async <T, R>(list: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
  const results: R[] = []
  let next = 0
  // Each worker takes the next item until none are left.
  const worker = async (): Promise<void> => {
    const index = next++
    if (index >= list.length) return
    results[index] = await fn(list[index]!)
    return worker()
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker))
  return results
}
