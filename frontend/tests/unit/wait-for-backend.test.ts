import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FAILURE_MESSAGE, waitForBackend } from "../../scripts/wait-for-backend.mjs";

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "wait-for-backend.mjs");

/** A fake clock: each sleep advances the clock, so the timeout is reached without waiting. */
function fakeClock() {
  let time = 0;
  return { now: () => time, sleep: async (ms: number) => { time += ms; } };
}

describe("waitForBackend (build guard)", () => {
  it("succeeds once the readiness probe answers 200", async () => {
    const answers = [503, 503, 200];
    const clock = fakeClock();
    const attempts = await waitForBackend({
      url: "https://backend.example/api/v1/health/ready", intervalMs: 5000, timeoutMs: 120_000,
      fetchImpl: async () => ({ status: answers.shift() ?? 200 }), ...clock,
    });
    expect(attempts).toBe(3);
  });

  it("counts network errors as not ready and keeps waiting", async () => {
    let calls = 0;
    const clock = fakeClock();
    const attempts = await waitForBackend({
      url: "https://backend.example/api/v1/health/ready", intervalMs: 5000, timeoutMs: 120_000,
      fetchImpl: async () => { calls += 1; if (calls < 2) throw new Error("ECONNRESET"); return { status: 200 }; }, ...clock,
    });
    expect(attempts).toBe(2);
  });

  it("fails with the refusal message after the timeout, and never reports success", async () => {
    const clock = fakeClock();
    const logged: string[] = [];
    await expect(waitForBackend({
      url: "https://backend.example/api/v1/health/ready", intervalMs: 5000, timeoutMs: 120_000,
      fetchImpl: async () => ({ status: 503 }), log: (line) => logged.push(line), ...clock,
    })).rejects.toThrow(FAILURE_MESSAGE);
    expect(FAILURE_MESSAGE).toContain("refusing to build a non-static site");
    expect(FAILURE_MESSAGE).toContain("SKIP_BACKEND_WAIT=1");
    expect(logged.length).toBeGreaterThan(20);
  });

  describe("command line", () => {
    let server: Server;
    let base = "";
    beforeAll(async () => {
      server = createServer((request, response) => {
        response.statusCode = request.url === "/api/v1/health/ready" ? 200 : 404;
        response.end("ok");
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
      const address = server.address();
      base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
    });
    afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

    it("skips the wait with SKIP_BACKEND_WAIT=1 and exits 0 without any backend", () => {
      const result = spawnSync(process.execPath, [script], {
        env: { ...process.env, SKIP_BACKEND_WAIT: "1", PUBLIC_BACKEND_URL: "http://127.0.0.1:9" }, encoding: "utf8",
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("SKIP_BACKEND_WAIT=1");
    });

    it("exits 0 when the probe answers 200 at the configured backend", async () => {
      // Async: the probe server lives in this process, so a blocking child call would starve it.
      const { stdout } = await promisify(execFile)(process.execPath, [script], {
        env: { ...process.env, SKIP_BACKEND_WAIT: "", PUBLIC_BACKEND_URL: base }, encoding: "utf8",
      });
      expect(stdout).toContain("Backend ready");
    });

    it("refuses to run without a backend URL unless skipped", () => {
      const env: NodeJS.ProcessEnv = { ...process.env, SKIP_BACKEND_WAIT: "" };
      delete env.PUBLIC_BACKEND_URL;
      delete env.BACKEND_URL;
      const result = spawnSync(process.execPath, [script], { env, encoding: "utf8" });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("SKIP_BACKEND_WAIT=1");
    });
  });
});
