import {
    createContext,
    useContext,
    useEffect,
    useReducer,
    type Dispatch,
    type ReactNode,
} from "react";
import { DeviceEvent, CompositeEvent } from "../../../proto/events";
import SSEClient from "./SSEClient";
import { env } from "../config/env";

export interface DeviceStatus {
    deviceId: string;
    online: boolean;
    lastSeen: Date;
}

interface DashboardState {
    recentEvents: DeviceEvent[];
    latestDetectionsByEventId: Record<string, CompositeEvent>;
    isConnected: boolean;
    deviceStatuses: Record<string, DeviceStatus>;
}

type DashboardAction =
    | { type: "SSE_STATUS"; connected: boolean }
    | { type: "DEVICE_EVENT"; payload: DeviceEvent }
    | { type: "COMPOSITE_EVENT"; payload: CompositeEvent }
    | { type: "CLEAR_EVENTS" };

const MAX_RECENT_EVENTS = 100;

const initialState: DashboardState = {
    recentEvents: [],
    latestDetectionsByEventId: {},
    isConnected: false,
    deviceStatuses: {},
};

function dashboardReducer(
    state: DashboardState,
    action: DashboardAction,
): DashboardState {
    switch (action.type) {
        case "SSE_STATUS":
            return { ...state, isConnected: action.connected };

        case "DEVICE_EVENT":
            const ev = action.payload;
            // const isVideoLossEvent = ev.eventType === "videoloss";
            return {
                ...state,
                recentEvents: [action.payload, ...state.recentEvents].slice(
                    0,
                    MAX_RECENT_EVENTS,
                ),
                deviceStatuses: {
                    ...state.deviceStatuses,
                    [ev.deviceId]: {
                        deviceId: ev.deviceId,
                        online: true,
                        lastSeen: ev.eventTime || new Date(),
                    },
                },
                // deviceStatuses: isVideoLossEvent
                //     ? {
                //           ...state.deviceStatuses,
                //           [ev.deviceId]: {
                //               deviceId: ev.deviceId,
                //               online: true,
                //               lastSeen: ev.eventTime || new Date(),
                //           },
                //       }
                //     : state.deviceStatuses,
            };

        case "COMPOSITE_EVENT":
            return {
                ...state,
                latestDetectionsByEventId: {
                    ...state.latestDetectionsByEventId,
                    [action.payload.uuid]: action.payload,
                },
            };

        case "CLEAR_EVENTS":
            return {
                ...state,
                recentEvents: [],
                latestDetectionsByEventId: {},
            };

        default:
            return state;
    }
}

const TelemetryStateContext = createContext<DashboardState | null>(null);
const TelemetryDispatchContext =
    createContext<Dispatch<DashboardAction> | null>(null);

export function TelemetryProvider({ children }: { children: ReactNode }) {
    const [state, dispatch] = useReducer(dashboardReducer, initialState);

    useEffect(() => {
        const client = SSEClient.getInstance();
        client.connect(`${env.BFF_API_PREFIX}/sse`);

        // const offStatus = client.on?.("status", (connected: boolean) => {
        //     dispatch({ type: "SSE_STATUS", connected });
        // });

        const offCameraEvent = client.on("message_log", (raw) => {
            dispatch({
                type: "DEVICE_EVENT",
                payload: DeviceEvent.fromJSON(raw),
            });
        });

        return () => {
            // offStatus?.();
            offCameraEvent();
            client.shutDown();
        };
    }, []);

    return (
        <TelemetryStateContext.Provider value={state}>
            <TelemetryDispatchContext.Provider value={dispatch}>
                {children}
            </TelemetryDispatchContext.Provider>
        </TelemetryStateContext.Provider>
    );
}

export function useTelemetryState(): DashboardState {
    const ctx = useContext(TelemetryStateContext);
    if (!ctx)
        throw new Error("useDashboardState must be inside DashboardProvider");
    return ctx;
}

export function useTelemetryDispatch(): Dispatch<DashboardAction> {
    const ctx = useContext(TelemetryDispatchContext);
    if (!ctx)
        throw new Error(
            "useDashboardDispatch must be inside DashboardProvider",
        );
    return ctx;
}
