import { createFileRoute } from "@tanstack/react-router";
import SignupForm from "../components/SignupForm";

export const Route = createFileRoute("/signup")({
    component: Signup,
});

function Signup() {
    const navigate = Route.useNavigate();

    return (
        <div className="p-2">
            <SignupForm
                onSuccess={() => {
                    navigate({
                        to: "/signin",
                        replace: true,
                    });
                }}
            ></SignupForm>
        </div>
    );
}
