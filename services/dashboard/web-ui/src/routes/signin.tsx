import { createFileRoute } from "@tanstack/react-router";
import SigninForm from "../components/SigninForm";
import { useDashboardDispatch, type User } from "../components/DashboardState";

export const Route = createFileRoute("/signin")({
    component: Signin,
});

function Signin() {
    const dispatch = useDashboardDispatch();
    const navigate = Route.useNavigate();

    return (
        <div className="p-2">
            <SigninForm
                onSuccess={(data: User) => {
                    dispatch({ type: "AUTHENTICATED", payload: data });
                    navigate({
                        to: "/",
                        replace: true,
                    });
                }}
            ></SigninForm>
        </div>
    );
}
