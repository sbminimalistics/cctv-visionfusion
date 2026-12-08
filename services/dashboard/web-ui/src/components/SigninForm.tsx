import { useForm } from "@tanstack/react-form";
import type { AnyFieldApi } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { env } from "../config/env";
import {
    ApiValidationError,
    type ValidationErrorResponse,
} from "../lib/errors";
import type { User } from "./DashboardState";

interface LoginValues {
    identifier: string;
    password: string;
}

type LoginResponse = { user: Pick<User, "username" | "email"> };

function FieldInfo({ field }: { field: AnyFieldApi }) {
    return (
        <>
            {field.state.meta.isTouched && !field.state.meta.isValid ? (
                <em>{field.state.meta.errors.join(",")}</em>
            ) : null}
            {field.state.meta.isValidating ? "validating..." : null}
        </>
    );
}

function SigninForm({ onSuccess }: { onSuccess: (data: User) => void }) {
    const mutation = useMutation<
        LoginResponse,
        ApiValidationError,
        LoginValues
    >({
        mutationFn: async (data) => {
            const res = await fetch(`${env.BFF_API_PREFIX}/sessions`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            });
            if (!res.ok) {
                const errRes: ValidationErrorResponse = await res
                    .json()
                    .catch(() => ({
                        error: "Request failed",
                    }));
                throw new ApiValidationError(errRes);
            }
            return res.json() as Promise<LoginResponse>;
        },
        onSuccess: (data: { user: Pick<User, "username" | "email"> }) => {
            const { username, email } = data.user;
            onSuccess({ username, email, authenticated: true });
        },
        onError: (err) => {
            console.error("SignupForm onError:", err);
        },
    });

    const form = useForm({
        defaultValues: {
            identifier: "",
            password: "",
        },
        onSubmit: async ({ value }) => {
            await mutation.mutateAsync(value);
        },
    });

    return (
        <>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    form.handleSubmit();
                }}
                className="flex flex-col gap-y-1"
            >
                <div className="flex gap-1 items-baseline">
                    {/* A type-safe field component*/}
                    <form.Field
                        name="identifier"
                        validators={{
                            onChange: ({ value }) =>
                                !value
                                    ? "username is required"
                                    : value.length < 3
                                      ? "username must be at least 3 characters"
                                      : undefined,
                            /* onChangeAsyncDebounceMs: 500,
                        onChangeAsync: async ({ value }) => {
                            await new Promise((resolve) =>
                                setTimeout(resolve, 1000),
                            );
                            return (
                                value.includes("error") &&
                                'No "error" allowed in first name'
                            );
                        }, */
                        }}
                        children={(field) => {
                            return (
                                <>
                                    <label htmlFor={field.name}>
                                        username or email:
                                    </label>
                                    <input
                                        id={field.name}
                                        name={field.name}
                                        value={field.state.value}
                                        onBlur={field.handleBlur}
                                        onChange={(e) =>
                                            field.handleChange(e.target.value)
                                        }
                                    />
                                    <FieldInfo field={field} />
                                </>
                            );
                        }}
                    />
                </div>
                <div className="flex gap-1 items-baseline">
                    <form.Field
                        name="password"
                        validators={{
                            onChange: ({ value, fieldApi }) =>
                                !value || value.length < 8
                                    ? "password must have at least 8 symbols"
                                    : undefined,
                        }}
                        children={(field) => (
                            <>
                                <label htmlFor={field.name}>password:</label>
                                <input
                                    id={field.name}
                                    name={field.name}
                                    value={field.state.value}
                                    type="password"
                                    onBlur={field.handleBlur}
                                    onChange={(e) =>
                                        field.handleChange(e.target.value)
                                    }
                                />
                                <FieldInfo field={field} />
                            </>
                        )}
                    />
                </div>
                <form.Subscribe
                    selector={(state) => [state.canSubmit, state.isSubmitting]}
                    children={([canSubmit, isSubmitting]) => (
                        <div className="flex gap-1">
                            <button type="submit" disabled={!canSubmit}>
                                {isSubmitting ? "..." : "sign in"}
                            </button>
                            <button
                                type="reset"
                                onClick={(e) => {
                                    // Avoid unexpected resets of form elements (especially <select> elements)
                                    e.preventDefault();
                                    form.reset();
                                }}
                            >
                                reset
                            </button>
                        </div>
                    )}
                />
            </form>
            {mutation.isError && (
                <div style={{ color: "red" }}>
                    <p>{mutation.error.message}</p>
                    {mutation.error.details && (
                        <ul>
                            {Object.entries(mutation.error.details).map(
                                ([field, messages]) =>
                                    messages.map((msg, idx) => (
                                        <div key={`${field}-${idx}`}>
                                            <strong>{field}:</strong> {msg}
                                        </div>
                                    )),
                            )}
                        </ul>
                    )}
                </div>
            )}
        </>
    );
}

export default SigninForm;
