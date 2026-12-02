import type { Logger } from "pino";

export interface AuthUser {
    id: string;
    email: string;
    username: string | null;
}

export type AppVariables = {
    user: AuthUser;
    log: Logger;
    sessionIdHash: Buffer;
};
