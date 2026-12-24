import { Queue, Worker } from "bullmq";

const queueName = "chaos-mls-sync";
const connection = {
  host: process.env.REDIS_HOST || "redis",
  port: 6379,
  maxRetriesPerRequest: null,
};
const defaultJobOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: 50,
  removeOnFail: false,
};

const stamp = () => new Date().toISOString();
const action = process.argv[2] || "work";
if (action === "enqueue" || action === "status") {
  const queue = new Queue(queueName, { connection, defaultJobOptions });
  try {
    if (action === "enqueue") {
      const job = await queue.add("read-only-reso-probe", {});
      console.log(`Queued local RESO probe job ${job.id}; attempts=3, exponential delay=2000ms.`);
    } else {
      const jobs = await queue.getJobs(["failed", "completed", "active", "delayed", "waiting"], 0, 4, false);
      for (const job of jobs) console.log(`Job ${job.id}: ${await job.getState()}, attempts made=${job.attemptsMade}, reason=${job.failedReason || "none"}`);
    }
  } finally {
    await queue.close();
  }
} else if (action === "work") {
  const endpoint = process.env.RESO_API_BASE_URL || "http://reso-mock:8080/failure";
  // Only the private exercise endpoint is allowed; no externally controlled fetch or live ingestion.
  if (!["http://reso-mock:8080/failure", "http://reso-mock:8080/healthy"].includes(endpoint)) {
    throw new Error("Only the local RESO simulator is allowed.");
  }
  const worker = new Worker(queueName, async (job) => {
    console.log(`${stamp()} Job ${job.id} attempt ${job.attemptsMade + 1}/${job.opts.attempts}`);
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000), redirect: "error" });
    if (!response.ok) throw new Error(`RESO HTTP ${response.status}`);
    await response.json();
    // Deliberately read-only: this project's actual listings must never be modified by the drill.
    return { verified: true };
  }, { connection });
  worker.on("failed", (job, error) => {
    if (!job) return;
    const final = job.attemptsMade >= (job.opts.attempts ?? 1);
    console.log(`${stamp()} Job ${job.id} failed: ${error.message}; ${final ? "retained in failed queue" : "retry scheduled in " + (2000 * 2 ** (job.attemptsMade - 1)) + " ms"}`);
  });
  worker.on("completed", job => console.log(`${stamp()} Job ${job.id} completed; listings unchanged.`));
  worker.on("error", () => console.error("Queue connection unavailable."));
  await worker.waitUntilReady();
  console.log("BullMQ worker ready; read-only RESO probe.");
  const close = async () => { await worker.close(); process.exit(0); };
  process.on("SIGTERM", close);
  process.on("SIGINT", close);
} else {
  throw new Error("Expected work, enqueue or status.");
}
