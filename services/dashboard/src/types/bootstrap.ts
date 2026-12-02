import { EventBufferService } from "../modules/device-events/event-buffer.service";
import { SseService } from "../modules/device-events/sse.service";
import { SessionsService } from "../modules/sessions/sessions.service";
import { UsersService } from "../modules/users/users.service";

export interface AppServices {
    eventBuffer: EventBufferService;
    users: UsersService;
    sessions: SessionsService;
    sse: SseService;
}

export interface AppMiddleware {
    requireAuth: ReturnType<typeof import("../middleware/requireAuth").createRequireAuth>;
}

export interface AppBootstrap {
    services: AppServices;
    middleware: AppMiddleware;
}
