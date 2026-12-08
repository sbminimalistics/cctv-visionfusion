import { createFileRoute } from "@tanstack/react-router";
import { useDashboardState } from "../components/DashboardState";

export const Route = createFileRoute("/")({
    component: Index,
});

function Index() {
    const state = useDashboardState();

    if (state.user.authenticated) return null;

    return (
        <div className="p-2 text-center">
            <div className="text-xs font-bold">
                please log in to continue...
            </div>
        </div>
    );
}
