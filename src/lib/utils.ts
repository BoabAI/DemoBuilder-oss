import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function pLimit(concurrency: number) {
  const queue: (() => void)[] = [];
  let activeCount = 0;

  const next = () => {
    activeCount--;
    if (queue.length > 0) {
      const job = queue.shift();
      if (job) job();
    }
  };

  return <T>(fn: () => Promise<T>): Promise<T> => {
    const run = async () => {
      activeCount++;
      try {
        const result = await fn();
        return result;
      } finally {
        next();
      }
    };

    if (activeCount < concurrency) {
      return run();
    }

    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        run().then(resolve).catch(reject);
      });
    });
  };
}
