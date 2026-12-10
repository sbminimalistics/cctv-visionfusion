import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { useUserState } from "../components/UserState";
import { TelemetryProvider } from "../components/TelemetryState";
import { usePortal } from "../components/HeaderPortalContext";
import DeviceSummary from "../components/DeviceSummary";

function AuthenticatedLayout() {
    const user = useUserState();
    const Portal = usePortal();

    if (!user.authenticated) {
        return <Navigate to="/" />;
    }

    return (
        <TelemetryProvider>
            <Outlet />
            <Portal>
                <DeviceSummary />
            </Portal>
        </TelemetryProvider>
    );
}

export const Route = createFileRoute("/_authenticated")({
    component: AuthenticatedLayout,
});
