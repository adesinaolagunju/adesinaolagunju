export declare const DEFAULT_TIMEOUT_MS: number;
export declare const DEFAULT_INTERVAL_MS: number;
export declare const READY_PATH: string;
export declare const FAILURE_MESSAGE: string;
export declare function waitForBackend(options: {
  url: string;
  timeoutMs?: number;
  intervalMs?: number;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<{ status: number }>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
}): Promise<number>;
