import { createRootRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { UserDetails } from "../components/UserDetails";
import {
    useDashboardDispatch,
    useDashboardState,
} from "../components/DashboardState";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { env } from "../config/env";

const RootLayout = () => {
    const state = useDashboardState();
    const dispatch = useDashboardDispatch();
    const navigate = useNavigate();

    const { data } = useQuery({
        queryKey: ["repoData"],
        queryFn: async () => {
            const response = await fetch(`${env.BFF_API_PREFIX}/sessions/current`);
            if (!response.ok) throw new Error("Failed to fetch repo data");

            const res = await response.json();
            if (state.user.authenticated !== true && res.user.id != null) {
                dispatch({
                    type: "AUTHENTICATED",
                    payload: {
                        username: res.user.username,
                        email: res.user.email,
                        authenticated: true,
                    },
                });
            }
            return res;
        },
    });

    useEffect(() => {
        if (state.user.authenticated) {
            navigate({ to: "/events", replace: true });
        } else {
            navigate({ to: "/", replace: true });
        }
    }, [state.user.authenticated, navigate]);

    return (
        <>
            <div className="flex flex-2 p-2 pt-1 flex-row">
                <UserDetails
                    onLogout={() => {
                        dispatch({
                            type: "AUTHENTICATED",
                            payload: {
                                authenticated: false,
                            },
                        });
                    }}
                />
            </div>
            <Outlet />
            <TanStackRouterDevtools />
        </>
    );
};

export const Route = createRootRoute({ component: RootLayout });
