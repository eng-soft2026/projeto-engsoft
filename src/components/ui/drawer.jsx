"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { findFocusableElements, keepFocusInside } from "./focus-trap.js";

export function Drawer({ isOpen, title, onClose, children }) {
    const panelRef = useRef(null);
    const titleId = useId();

    useEffect(() => {
        if (!isOpen) {
            return undefined;
        }

        const previouslyFocused = document.activeElement;
        const [firstElement = panelRef.current] = findFocusableElements(
            panelRef.current,
        );
        firstElement.focus();

        return () => {
            previouslyFocused?.focus?.();
        };
    }, [isOpen]);

    if (!isOpen) {
        return null;
    }

    function handleKeyDown(event) {
        if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
            return;
        }

        if (event.key === "Tab") {
            keepFocusInside(event, panelRef.current);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex justify-end">
            <div
                aria-hidden="true"
                data-testid="drawer-backdrop"
                onClick={onClose}
                className="bg-foreground/50 absolute inset-0"
            />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                aria-labelledby={titleId}
                onKeyDown={handleKeyDown}
                className="bg-surface relative flex h-full w-full max-w-sm flex-col gap-4 overflow-y-auto p-6 shadow-xl"
            >
                <div className="flex items-center justify-between gap-4">
                    <h2
                        id={titleId}
                        className="text-foreground text-lg font-semibold"
                    >
                        {title}
                    </h2>
                    <button
                        type="button"
                        aria-label="Fechar"
                        onClick={onClose}
                        className="rounded-control text-muted-foreground hover:bg-muted focus-visible:ring-ring p-1 focus-visible:ring-2 focus-visible:outline-none"
                    >
                        <X aria-hidden="true" className="size-5" />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}
