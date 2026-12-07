import { useId } from "react";
import { Star } from "lucide-react";
import { joinClassNames } from "../../utils/class-names.js";

export const STAR_RATING_MAX = 5;

const STAR_VALUES = Array.from(
    { length: STAR_RATING_MAX },
    (_, index) => index + 1,
);

export function formatStarLabel(value) {
    return value === 1 ? "1 estrela" : `${value} estrelas`;
}

export function formatRatingLabel(value) {
    return `Nota ${value} de ${STAR_RATING_MAX}`;
}

function StarIcon({ isFilled, className }) {
    return (
        <Star
            aria-hidden="true"
            className={joinClassNames(
                isFilled
                    ? "fill-warning text-warning"
                    : "text-muted-foreground",
                className,
            )}
        />
    );
}

export function StarRatingInput({
    label,
    name,
    value,
    onChange,
    error,
    isRequired = false,
    isDisabled = false,
}) {
    const generatedId = useId();
    const groupName = name ?? generatedId;
    const errorId = error ? `${generatedId}-error` : undefined;

    return (
        <fieldset
            className="flex flex-col gap-1"
            aria-describedby={errorId}
            disabled={isDisabled}
        >
            <legend className="text-foreground text-sm font-medium">
                {label}
                {isRequired && (
                    <span aria-hidden="true" className="text-danger ml-0.5">
                        *
                    </span>
                )}
            </legend>
            <div className="flex items-center gap-1">
                {STAR_VALUES.map((starValue) => (
                    <label
                        key={starValue}
                        className="rounded-control has-[:focus-visible]:ring-ring cursor-pointer p-0.5 has-[:focus-visible]:ring-2"
                    >
                        <input
                            type="radio"
                            name={groupName}
                            value={starValue}
                            checked={value === starValue}
                            required={isRequired}
                            aria-invalid={error ? true : undefined}
                            onChange={() => onChange(starValue)}
                            className="sr-only"
                        />
                        <StarIcon
                            isFilled={value >= starValue}
                            className="size-6"
                        />
                        <span className="sr-only">
                            {formatStarLabel(starValue)}
                        </span>
                    </label>
                ))}
            </div>
            {error && (
                <p id={errorId} role="alert" className="text-danger text-xs">
                    {error}
                </p>
            )}
        </fieldset>
    );
}

export function StarRatingDisplay({ value, className }) {
    return (
        <span
            role="img"
            aria-label={formatRatingLabel(value)}
            className={joinClassNames("inline-flex items-center", className)}
        >
            {STAR_VALUES.map((starValue) => (
                <StarIcon
                    key={starValue}
                    isFilled={value >= starValue}
                    className="size-4"
                />
            ))}
        </span>
    );
}
