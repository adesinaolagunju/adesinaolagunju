export declare function deploymentKind(env: Record<string, string | undefined>): "production" | "preview" | "local";
export declare function deployProblems(env: Record<string, string | undefined>): { kind: string; problems: string[]; warnings: string[] };
