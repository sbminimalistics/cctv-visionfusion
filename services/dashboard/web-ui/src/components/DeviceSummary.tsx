import { useEffect, useState } from "react";
import { useTelemetryState } from "./TelemetryState";

export default function DeviceSummary() {
    const state = useTelemetryState();
    const [, setTick] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setTick((tick) => tick + 1);
        }, 5000);

        return () => clearInterval(interval);
    }, []);

    // const oneMinBehind = new Date(now.setMinutes(now.getMinutes() - 1));
    const threshold = Date.now() - 1e4;

    return (
        <div className="flex gap-2 ml-2 mr-2">
            {Object.entries(state.deviceStatuses).map(([id, device]) => (
                <div
                    key={id}
                    className="flex items-center gap-1"
                    title={device.lastSeen.toLocaleString("sw")}
                >
                    <div
                        className={
                            "w-2 h-2 rounded-full mt-1 " +
                            (device.lastSeen > new Date(threshold)
                                ? "bg-green-500"
                                : "bg-red-500")
                        }
                    ></div>
                    {device.deviceId}
                </div>
            ))}
        </div>
    );
}
