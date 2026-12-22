export class RateLimiter {
  private readonly maxConcurrency: number;
  private activeCount = 0;
  private readonly queue: Array<() => void> = [];

  constructor(maxConcurrency = 3) {
    this.maxConcurrency = Math.max(1, maxConcurrency);
  }

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        this.activeCount++;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.activeCount--;
            const next = this.queue.shift();
            if (next) next();
          });
      };

      if (this.activeCount < this.maxConcurrency) {
        run();
      } else {
        this.queue.push(run);
      }
    });
  }
}

export async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}
