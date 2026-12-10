import { createFileRoute } from "@tanstack/react-router";
import { env } from "../../config/env";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/events")({
    component: Events,
});

function Events() {
    // const { isPending, error, data } = useQuery({
    const {} = useQuery({
        queryKey: ["repoData"],
        queryFn: async () => {
            const response = await fetch(
                `${env.BFF_API_PREFIX}/users/me`,
            );
            if (!response.ok) throw new Error("Failed to fetch repo data");
            return response.json();
        },
    });

    return (
        <div className="p-2 text-center">
            <div className="text-xs font-bold min-h-screen">
                dashboard events
            </div>
        </div>
    );
}
