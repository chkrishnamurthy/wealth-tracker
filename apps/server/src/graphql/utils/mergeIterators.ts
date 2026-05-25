// Merge multiple async iterators into one. Used to subscribe to multiple
// quote topics through a single GraphQL subscription stream.
export async function* mergeAsyncIterators<T>(
  iterators: AsyncIterableIterator<T>[],
): AsyncGenerator<T> {
  const wrappers = iterators.map((iter, idx) =>
    iter.next().then((res) => ({ res, idx, iter })),
  );
  const active = new Map(wrappers.map((p, i) => [i, p]));

  while (active.size > 0) {
    const next = await Promise.race(active.values());
    if (next.res.done) {
      active.delete(next.idx);
      continue;
    }
    yield next.res.value;
    active.set(
      next.idx,
      next.iter.next().then((res) => ({ res, idx: next.idx, iter: next.iter })),
    );
  }
}
