"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { apiFetch } from "../../../lib/api-client.js";
import { ERROR_CODES } from "../../../lib/errors.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import {
    createFavoriteListSchema,
    FAVORITE_LIST_NAME_MAX_LENGTH,
} from "../../../schemas/favorite-schemas.js";
import { joinClassNames } from "../../../utils/class-names.js";
import {
    buildCreateFavoriteListRequest,
    buildFavoritesHref,
    buildRemoveFavoriteRequest,
    describeFavoriteItem,
    FAVORITE_TAB_OPTIONS,
    formatFavoriteCount,
    isFavoriteItemAvailable,
} from "../favorite-lists.js";

const TAB_LINK_CLASS =
    "rounded-control focus-visible:ring-ring inline-flex h-9 items-center px-3 text-sm font-medium focus-visible:ring-2 focus-visible:outline-none";

export function FavoriteTabsNav({ tab }) {
    return (
        <nav aria-label="Tipo de favorito">
            <ul className="flex flex-wrap gap-2">
                {FAVORITE_TAB_OPTIONS.map(({ value, label }) => {
                    const isCurrent = value === tab;
                    return (
                        <li key={value}>
                            <Link
                                href={buildFavoritesHref(value)}
                                aria-current={isCurrent ? "page" : undefined}
                                className={joinClassNames(
                                    TAB_LINK_CLASS,
                                    isCurrent
                                        ? "bg-primary text-primary-foreground"
                                        : "border-border bg-surface text-foreground hover:bg-muted border",
                                )}
                            >
                                {label}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}

function CreateFavoriteListForm({ kind }) {
    const router = useRouter();
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: createFavoriteListSchema,
        defaultValues: { name: "" },
        submit: ({ name }) => {
            const { path, options } = buildCreateFavoriteListRequest(
                kind,
                name,
            );
            return apiFetch(path, options);
        },
        successMessage: "Lista criada.",
        fieldErrorCodes: {
            [ERROR_CODES.FAVORITE_LIST_ALREADY_EXISTS]: "name",
            [ERROR_CODES.VALIDATION_ERROR]: "name",
        },
        onSuccess: () => {
            form.reset({ name: "" });
            router.refresh();
        },
    });

    return (
        <form
            noValidate
            onSubmit={onSubmit}
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
            <FormField
                label="Nova lista"
                error={form.formState.errors.name?.message}
                className="flex-1"
            >
                <Input
                    maxLength={FAVORITE_LIST_NAME_MAX_LENGTH}
                    {...form.register("name")}
                />
            </FormField>
            <Button type="submit" isLoading={isSubmitting}>
                Criar lista
            </Button>
            <FormError message={formError} />
        </form>
    );
}

function FavoriteItem({ kind, item, onRemove, isRemoving }) {
    const { title, subtitle, href } = describeFavoriteItem(kind, item);
    const isAvailable = isFavoriteItemAvailable(kind, item);

    return (
        <li className="border-border flex items-center justify-between gap-3 border-t py-3 first:border-t-0">
            <div className="flex flex-col gap-1">
                {isAvailable ? (
                    <Link
                        href={href}
                        className="text-foreground font-medium hover:underline"
                    >
                        {title}
                    </Link>
                ) : (
                    <span className="text-foreground font-medium">{title}</span>
                )}
                {subtitle && (
                    <span className="text-muted-foreground text-sm">
                        {subtitle}
                    </span>
                )}
                {!isAvailable && (
                    <Badge tone="warning" className="w-fit">
                        Indisponível
                    </Badge>
                )}
            </div>
            <Button
                type="button"
                variant="ghost"
                size="sm"
                isLoading={isRemoving}
                aria-label={`Remover ${title} da lista`}
                onClick={() => onRemove(item)}
            >
                <Trash2 aria-hidden="true" className="size-4" />
                Remover
            </Button>
        </li>
    );
}

function FavoriteListCard({ kind, list }) {
    const router = useRouter();
    const [removingItemId, setRemovingItemId] = useState(null);
    const titleId = `favorite-list-${list.id}`;

    async function removeItem(item) {
        if (removingItemId) {
            return;
        }
        const { path, options } = buildRemoveFavoriteRequest(
            kind,
            list.id,
            item.id,
        );
        setRemovingItemId(item.id);
        try {
            await apiFetch(path, options);
            toast.success("Favorito removido.");
            router.refresh();
        } catch (error) {
            toast.error(resolveErrorMessage(error));
        } finally {
            setRemovingItemId(null);
        }
    }

    return (
        <Card aria-labelledby={titleId} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
                <CardTitle>
                    <span id={titleId}>{list.name}</span>
                </CardTitle>
                <span className="text-muted-foreground text-sm">
                    {formatFavoriteCount(list.items.length)}
                </span>
            </div>
            {list.items.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                    Lista vazia. Use o botão Favoritar na página do hotel ou do
                    quarto.
                </p>
            ) : (
                <ul>
                    {list.items.map((item) => (
                        <FavoriteItem
                            key={item.id}
                            kind={kind}
                            item={item}
                            isRemoving={removingItemId === item.id}
                            onRemove={removeItem}
                        />
                    ))}
                </ul>
            )}
        </Card>
    );
}

export function FavoriteListsView({ kind, lists }) {
    return (
        <div className="flex flex-col gap-6">
            <CreateFavoriteListForm kind={kind} />
            {lists.length === 0 ? (
                <EmptyState
                    icon={Heart}
                    title="Nenhuma lista ainda"
                    description="Crie uma lista para guardar seus favoritos."
                />
            ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                    {lists.map((list) => (
                        <FavoriteListCard
                            key={list.id}
                            kind={kind}
                            list={list}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
