import { createFileRoute } from "@tanstack/react-router";
import { env } from "../config/env";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/events")({
    component: Events,
});

function Events() {
    // const { isPending, error, data } = useQuery({
    const {} = useQuery({
        queryKey: ["repoData"],
        queryFn: async () => {
            const response = await fetch(
                // `${env.BFF_HOST}:${env.BFF_PORT}${env.BFF_API_PREFIX}/users/me`,
                `${env.BFF_API_PREFIX}/users/me`,
                // { credentials: "include" },
            );
            if (!response.ok) throw new Error("Failed to fetch repo data");
            return response.json();
        },
    });

    return (
        <div className="p-2 text-center">
            <div className="text-xs font-bold">
                dashboard events
            </div>
        </div>
    );
}
