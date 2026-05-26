// In-memory job queue. For production use BullMQ with Redis.
// Provides a simple interface for enqueuing and processing background jobs.

export interface Job<T = unknown> {
  id: string;
  type: string;
  payload: T;
  createdAt: number;
  attempts: number;
  maxAttempts: number;
  status: "pending" | "running" | "completed" | "failed";
}

export type JobHandler<T = unknown> = (job: Job<T>) => Promise<void>;

export class InMemoryQueue {
  private jobs = new Map<string, Job>();
  private handlers = new Map<string, JobHandler>();
  private jobId = 0;

  register<T>(jobType: string, handler: JobHandler<T>): void {
    this.handlers.set(jobType, handler as JobHandler);
  }

  async enqueue<T>(jobType: string, payload: T, options?: { maxAttempts?: number }): Promise<Job<T>> {
    const job: Job<T> = {
      id: `job-${++this.jobId}`,
      type: jobType,
      payload,
      createdAt: Date.now(),
      attempts: 0,
      maxAttempts: options?.maxAttempts ?? 3,
      status: "pending",
    };

    this.jobs.set(job.id, job);

    // Schedule processing immediately
    setImmediate(() => this.process(job.id));

    return job;
  }

  private async process(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.attempts += 1;
    job.status = "running";

    const handler = this.handlers.get(job.type);
    if (!handler) {
      job.status = "failed";
      return;
    }

    try {
      await handler(job);
      job.status = "completed";
    } catch (err) {
      if (job.attempts < job.maxAttempts) {
        job.status = "pending";
        // Exponential backoff
        const delayMs = Math.pow(2, job.attempts - 1) * 1000;
        setTimeout(() => this.process(jobId), delayMs);
      } else {
        job.status = "failed";
      }
    }
  }

  getJob(id: string): Job | undefined {
    return this.jobs.get(id);
  }

  getAllJobs(): Job[] {
    return Array.from(this.jobs.values());
  }

  clear(): void {
    this.jobs.clear();
  }
}
