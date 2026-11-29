const propertyRefreshGenerations = new Map<string, number>();
const propertyCacheQueues = new Map<string, Promise<void>>();

export function getPropertyRefreshGeneration(uprn: string): number {
  return propertyRefreshGenerations.get(uprn) ?? 0;
}

export function invalidatePropertyRefresh(uprn: string): void {
  propertyRefreshGenerations.set(uprn, getPropertyRefreshGeneration(uprn) + 1);
}

export async function withPropertyCacheLock<T>(
  uprn: string,
  operation: () => Promise<T>
): Promise<T> {
  const previous = propertyCacheQueues.get(uprn) ?? Promise.resolve();
  let release!: () => void;
  const lock = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queued = previous.then(() => lock);
  propertyCacheQueues.set(uprn, queued);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (propertyCacheQueues.get(uprn) === queued) {
      propertyCacheQueues.delete(uprn);
    }
  }
}
