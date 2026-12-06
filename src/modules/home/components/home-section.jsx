export function HomeSection({ id, title, description, children }) {
    const headingId = `${id}-title`;

    return (
        <section aria-labelledby={headingId} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <h2
                    id={headingId}
                    className="text-foreground text-xl font-semibold"
                >
                    {title}
                </h2>
                {description && (
                    <p className="text-muted-foreground text-sm">
                        {description}
                    </p>
                )}
            </div>
            {children}
        </section>
    );
}
