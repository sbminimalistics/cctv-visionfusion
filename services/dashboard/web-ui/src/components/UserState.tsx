import {
    createContext,
    useContext,
    useReducer,
    type Dispatch,
    type ReactNode,
} from "react";

export interface User {
    username?: string;
    email?: string;
    authenticated: boolean;
}

export interface DeviceStatus {
    deviceId: string;
    online: boolean;
    lastSeen: Date;
}

interface UserState {
    username?: string | undefined;
    email?: string | undefined;
    authenticated: boolean;
}

interface UserAuthentication {
    username?: string | undefined;
    email?: string | undefined;
    authenticated: boolean;
}

type UserAction = { type: "AUTHENTICATED"; payload: UserAuthentication };

const initialState: UserState = {
    authenticated: false,
};

function userReducer(state: UserState, action: UserAction): UserState {
    switch (action.type) {
        case "AUTHENTICATED":
            return {
                ...state,
                authenticated: action.payload.authenticated,
                username: action.payload.username,
                email: action.payload.email,
            };

        default:
            return state;
    }
}

const UserStateContext = createContext<UserState | null>(null);
const UserDispatchContext = createContext<Dispatch<UserAction> | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
    const [state, dispatch] = useReducer(userReducer, initialState);

    return (
        <UserStateContext.Provider value={state}>
            <UserDispatchContext.Provider value={dispatch}>
                {children}
            </UserDispatchContext.Provider>
        </UserStateContext.Provider>
    );
}

export function useUserState(): UserState {
    const ctx = useContext(UserStateContext);
    if (!ctx) throw new Error("useUserState must be inside UserProvider");
    return ctx;
}

export function useUserDispatch(): Dispatch<UserAction> {
    const ctx = useContext(UserDispatchContext);
    if (!ctx) throw new Error("useUserDispatch must be inside UserProvider");
    return ctx;
}
