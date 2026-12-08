import { Link } from "@tanstack/react-router";
import { useDashboardState } from "./DashboardState";
import { useMutation } from "@tanstack/react-query";
import {
    ApiValidationError,
    type ValidationErrorResponse,
} from "../lib/errors";
import { env } from "../config/env";
import { useEffect } from "react";

export function UserDetails({ onLogout }: { onLogout: () => void }) {
    const state = useDashboardState();

    useEffect(() => {}, [state.user])

    const mutation = useMutation<unknown, ApiValidationError>({
        mutationFn: async () => {
            const res = await fetch(`${env.BFF_API_PREFIX}/sessions/current`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
            });
            if (res.ok || res.status === 401) {
                return;
            } else {
                const errRes: ValidationErrorResponse = await res
                    .json()
                    .catch(() => ({
                        error: "Request failed",
                    }));
                throw new ApiValidationError(errRes);
            }
        },
        onSuccess: () => {
            onLogout();
        },
        onError: (err) => {
            console.error("logout onError:", err.message, err);
        },
    });

    const identifier = state.user.username || state.user.email;

    return (
        <div className="flex flex-1 flex-row justify-between gap-2">
            <div>CCTV VisionFusion</div>
            <nav className="self-end flex gap-2">
                {state.user.authenticated ? (
                    <div className="flex flex-row gap-2">
                        {identifier ? (
                            <>
                                <div>{identifier}</div>
                                <div>|</div>
                            </>
                        ) : null}
                        <button
                            type="button"
                            className="[&.active]:font-bold"
                            onClick={async () => {
                                await mutation.mutateAsync();
                            }}
                        >
                            sign out
                        </button>
                    </div>
                ) : (
                    <>
                        <Link to="/signin" className="[&.active]:font-bold">
                            sign in
                        </Link>
                        <div>|</div>
                        <Link to="/signup" className="[&.active]:font-bold">
                            sign up
                        </Link>
                    </>
                )}
            </nav>
        </div>
    );
}
