import { CompositeEvent, DeviceEvent } from "../../../proto/events.js";
import { logger } from "../../logger.js";
import type { EventBufferService } from "./event-buffer.service.js";

export interface RmqMessageControllerDeps {
    eventBufferService: EventBufferService;
}

export function createRmqMessageController({
    eventBufferService,
}: RmqMessageControllerDeps) {
    return {
        handleDeviceEventMessage(data: DeviceEvent) {
            const ev = DeviceEvent.toJSON(data);
            eventBufferService.push(ev);
        },

        handleCompositeEventMessage(data: CompositeEvent) {
            const ev = CompositeEvent.toJSON(data);
            eventBufferService.push(ev);
        },
    };
}

export type RmqMessageController = ReturnType<
    typeof createRmqMessageController
>;
