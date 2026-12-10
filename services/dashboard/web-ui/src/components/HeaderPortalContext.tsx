import { createContext, useContext, useState, useCallback } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

type HeaderPortalContextType = {
    headerEl: HTMLElement | null;
    setHeaderEl: (el: HTMLElement | null) => void;
};

const HeaderPortalContext = createContext<HeaderPortalContextType | null>(null);

export function HeaderPortalProvider({ children }: { children: ReactNode }) {
    const [headerEl, setHeaderEl] = useState<HTMLElement | null>(null);

    return (
        <HeaderPortalContext.Provider value={{ headerEl, setHeaderEl }}>
            {children}
        </HeaderPortalContext.Provider>
    );
}

export function useHeaderTarget() {
    const context = useContext(HeaderPortalContext);
    if (!context) {
        throw new Error(
            "useHeaderTarget must be used within a HeaderPortalProvider",
        );
    }
    // Callback ref ensures a re-render triggers as soon as the header mounts
    return useCallback(
        (node: HTMLElement | null) => {
            context.setHeaderEl(node);
        },
        [context],
    );
}

export function usePortal() {
    const context = useContext(HeaderPortalContext);
    if (!context) {
        throw new Error("usePortal must be used within a HeaderPortalProvider");
    }

    const Portal = useCallback(
        ({ children }: { children: ReactNode }) => {
            if (!context.headerEl) return null;
            return createPortal(children, context.headerEl);
        },
        [context.headerEl],
    );

    return Portal;
}
