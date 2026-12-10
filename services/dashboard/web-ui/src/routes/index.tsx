import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useUserState } from "../components/UserState";

export const Route = createFileRoute("/")({
    component: Index,
});

function Index() {
    const user = useUserState();

    if (user.authenticated) {
        return <Navigate to="/" />;
    }

    return (
        <div className="p-2 text-center">
            <div className="text-xs font-bold">
                please log in to continue...
            </div>
        </div>
    );
}
