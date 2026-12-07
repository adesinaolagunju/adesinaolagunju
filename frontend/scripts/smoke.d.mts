/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed fetch injection, used only by the unit tests */
export declare function parseArgs(argv: string[]): { base?: string; api?: string; preview: boolean; bypass?: string };
export declare function runSmoke(options: { base: string; api: string; preview?: boolean; bypass?: string; fetchImpl?: (url: string, init?: object) => Promise<any> }): Promise<{ name: string; ok: boolean; skipped?: boolean; detail: string }[]>;
export declare function table(results: { name: string; ok: boolean; skipped?: boolean; detail: string }[]): string;
