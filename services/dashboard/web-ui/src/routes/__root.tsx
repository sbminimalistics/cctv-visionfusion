import { createRootRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { UserDetails } from "../components/UserDetails";
import { useUserDispatch, useUserState } from "../components/UserState";
import { useQuery } from "@tanstack/react-query";
import React, { Suspense, useEffect } from "react";
import { env } from "../config/env";
// import DeviceSummary from "../components/DeviceSummary";
import { useHeaderTarget } from "../components/HeaderPortalContext";

const RootLayout = () => {
    const state = useUserState();
    const dispatch = useUserDispatch();
    const navigate = useNavigate();
    const headerRef = useHeaderTarget();

    const { data } = useQuery({
        queryKey: ["repoData"],
        queryFn: async () => {
            const response = await fetch(
                `${env.BFF_API_PREFIX}/sessions/current`,
            );
            if (!response.ok) throw new Error("Failed to fetch repo data");

            const res = await response.json();
            if (state.authenticated !== true && res.user.id != null) {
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
        if (state.authenticated) {
            navigate({ to: "/events", replace: true });
        } else {
            navigate({ to: "/", replace: true });
        }
    }, [state.authenticated, navigate]);

    const Devtools =
        import.meta.env.MODE === "dev"
            ? React.lazy(() => import("../DevtoolsPanel"))
            : () => null;

    return (
        <>
            <div className="flex flex-2 p-2 pt-1 flex-col gap-1 border-b border-gray-300">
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
            <div ref={headerRef} className="sticky top-0 bg-white border-b border-gray-300 pb-1"></div>
            <Outlet />
            <Suspense fallback={null}>
                <Devtools />
            </Suspense>
        </>
    );
};

export const Route = createRootRoute({ component: RootLayout });
