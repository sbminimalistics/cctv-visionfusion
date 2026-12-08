import { useForm } from "@tanstack/react-form";
import type { AnyFieldApi } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { env } from "../config/env";
import {
    ApiValidationError,
    type ValidationErrorResponse,
} from "../lib/errors";

interface SignupValues {
    username: string;
    email: string;
    password: string;
    password_repeat: string;
}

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

function SignupForm({ onSuccess }: { onSuccess: () => void }) {
    const mutation = useMutation<
        unknown,
        ApiValidationError,
        Omit<SignupValues, "password_repeat">
    >({
        mutationFn: async (data) => {
            const res = await fetch(
                // `${env.BFF_HOST}:${env.BFF_PORT}${env.BFF_API_PREFIX}/users`,
                `${env.BFF_API_PREFIX}/users`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(data),
                },
            );
            if (!res.ok) {
                const errRes: ValidationErrorResponse = await res
                    .json()
                    .catch(() => ({
                        error: "Request failed",
                    }));
                throw new ApiValidationError(errRes);
            }
            return res.json();
        },
        onSuccess: () => {
            onSuccess();
        },
        onError: (err) => {
            console.log("SignupForm onError:", err);
        },
    });

    const form = useForm({
        defaultValues: {
            username: "",
            email: "",
            password: "",
            password_repeat: "",
        },
        onSubmit: async ({ value }) => {
            // Strip password_repeat before sending to the API
            const { password_repeat, ...payload } = value;
            await mutation.mutateAsync(payload);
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
                        name="username"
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
                            // Avoid hasty abstractions. Render props are great!
                            return (
                                <>
                                    <label htmlFor={field.name}>
                                        username:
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
                        name="email"
                        validators={{
                            onChange: ({ value }) =>
                                !/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/.test(
                                    value,
                                )
                                    ? "invalid email id"
                                    : undefined,
                        }}
                        children={(field) => (
                            <>
                                <label htmlFor={field.name}>email:</label>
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
                        )}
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
                <div className="flex gap-1 items-baseline">
                    <form.Field
                        name="password_repeat"
                        validators={{
                            onChange: ({ value, fieldApi }) =>
                                !value ||
                                value != fieldApi.form.getFieldValue("password")
                                    ? "password repeat must match password provided"
                                    : undefined,
                        }}
                        children={(field) => (
                            <>
                                <label htmlFor={field.name}>
                                    repeat password:
                                </label>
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
                                {isSubmitting ? "..." : "submit"}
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

export default SignupForm;
