"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { Checkbox } from "../../../components/ui/checkbox.jsx";
import { Drawer } from "../../../components/ui/drawer.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Spinner } from "../../../components/ui/spinner.jsx";
import { useFavoriteLists } from "../../../hooks/use-favorite-lists.js";
import { redirectToLogin } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import {
    createFavoriteListSchema,
    FAVORITE_LIST_NAME_MAX_LENGTH,
} from "../../../schemas/favorite-schemas.js";
import { joinClassNames } from "../../../utils/class-names.js";
import { findListItem, isTargetFavorited } from "../favorite-lists.js";

function NewFavoriteListForm({ onCreate }) {
    const [name, setName] = useState("");
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        const parsed = createFavoriteListSchema.safeParse({ name });
        if (!parsed.success) {
            setErrorMessage(parsed.error.issues[0].message);
            return;
        }
        setIsSubmitting(true);
        setErrorMessage(null);
        try {
            await onCreate(parsed.data.name);
            setName("");
        } catch (error) {
            setErrorMessage(resolveErrorMessage(error));
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <form
            noValidate
            onSubmit={handleSubmit}
            className="border-border flex flex-col gap-2 border-t pt-4"
        >
            <FormField label="Nova lista" error={errorMessage}>
                <Input
                    value={name}
                    maxLength={FAVORITE_LIST_NAME_MAX_LENGTH}
                    onChange={(event) => setName(event.target.value)}
                />
            </FormField>
            <Button type="submit" variant="secondary" isLoading={isSubmitting}>
                Criar lista e salvar
            </Button>
        </form>
    );
}

function FavoriteListOptions({ kind, targetId, favorites }) {
    const { lists, loadError, busyListIds, reload, toggleList } = favorites;

    if (loadError) {
        return (
            <div className="flex flex-col gap-2">
                <FormError message={loadError} />
                <Button type="button" variant="secondary" onClick={reload}>
                    Tentar novamente
                </Button>
            </div>
        );
    }
    if (!lists) {
        return <Spinner label="Carregando listas" />;
    }
    if (lists.length === 0) {
        return (
            <p className="text-muted-foreground text-sm">
                Você ainda não tem listas. Crie a primeira abaixo.
            </p>
        );
    }

    return (
        <fieldset className="flex flex-col gap-3">
            <legend className="text-muted-foreground mb-2 text-sm">
                Salvar nas listas
            </legend>
            {lists.map((list) => (
                <Checkbox
                    key={list.id}
                    label={list.name}
                    checked={findListItem(kind, list, targetId) !== null}
                    disabled={busyListIds.has(list.id)}
                    onChange={() => toggleList(list)}
                />
            ))}
        </fieldset>
    );
}

export function FavoriteButton({
    kind,
    targetId,
    targetName,
    isSignedIn,
    isCustomer,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const favorites = useFavoriteLists({
        kind,
        targetId,
        isEnabled: isCustomer,
    });

    if (isSignedIn && !isCustomer) {
        return null;
    }

    const isFavorited = isTargetFavorited(
        kind,
        favorites.lists ?? [],
        targetId,
    );

    function handleClick() {
        if (!isSignedIn) {
            redirectToLogin();
            return;
        }
        setIsOpen(true);
    }

    return (
        <>
            <Button
                type="button"
                variant="secondary"
                aria-pressed={isFavorited}
                onClick={handleClick}
            >
                <Heart
                    aria-hidden="true"
                    className={joinClassNames(
                        "size-4",
                        isFavorited && "fill-danger text-danger",
                    )}
                />
                {isFavorited ? "Favoritado" : "Favoritar"}
            </Button>
            <Drawer
                isOpen={isOpen}
                title={`Favoritar ${targetName}`}
                onClose={() => setIsOpen(false)}
            >
                <FavoriteListOptions
                    kind={kind}
                    targetId={targetId}
                    favorites={favorites}
                />
                <NewFavoriteListForm
                    onCreate={favorites.createListWithTarget}
                />
            </Drawer>
        </>
    );
}
