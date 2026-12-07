/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed audit results, used only by the unit tests */
export declare const TITLE_MIN: number;
export declare const DESCRIPTION_MIN: number;
export declare const DESCRIPTION_MAX: number;
export declare function normalise(url: string): string;
export declare function auditHtml(html: string, url: string, options?: { preview?: boolean }): Record<string, any>;
export declare function runAudit(base: string, options?: { fetchImpl?: (url: string, init?: object) => Promise<any>; log?: (url: string) => void; imageOrigin?: string | null; preview?: boolean; bypass?: string }): Promise<Record<string, any>>;
export declare function markdownSummary(result: Record<string, any>): string;
