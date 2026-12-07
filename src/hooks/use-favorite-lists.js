import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "../lib/api-client.js";
import { resolveErrorMessage } from "../lib/error-messages.js";
import {
    addItemToList,
    buildAddFavoriteRequest,
    buildCreateFavoriteListRequest,
    buildPendingItem,
    buildRemoveFavoriteRequest,
    findListItem,
    getFavoriteListsPath,
    removeItemFromList,
    replaceListItem,
} from "../modules/favorites/favorite-lists.js";

export function useFavoriteLists({ kind, targetId, isEnabled }) {
    const [lists, setLists] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [busyListIds, setBusyListIds] = useState(() => new Set());

    const loadLists = useCallback(async () => {
        setLoadError(null);
        try {
            const data = await apiFetch(getFavoriteListsPath(kind));
            setLists(data.lists);
        } catch (error) {
            setLoadError(resolveErrorMessage(error));
        }
    }, [kind]);

    useEffect(() => {
        if (!isEnabled) {
            return;
        }
        loadLists();
    }, [isEnabled, loadLists]);

    function markBusy(listId, isBusy) {
        setBusyListIds((current) => {
            const next = new Set(current);
            if (isBusy) {
                next.add(listId);
            } else {
                next.delete(listId);
            }
            return next;
        });
    }

    async function addToList(listId) {
        const pendingItem = buildPendingItem(kind, listId, targetId);
        setLists((current) => addItemToList(current, listId, pendingItem));
        const { path, options } = buildAddFavoriteRequest(
            kind,
            listId,
            targetId,
        );
        try {
            const data = await apiFetch(path, options);
            setLists((current) =>
                replaceListItem(current, listId, pendingItem.id, data.item),
            );
            return true;
        } catch (error) {
            setLists((current) =>
                removeItemFromList(current, listId, pendingItem.id),
            );
            toast.error(resolveErrorMessage(error));
            return false;
        }
    }

    async function removeFromList(listId, item) {
        setLists((current) => removeItemFromList(current, listId, item.id));
        const { path, options } = buildRemoveFavoriteRequest(
            kind,
            listId,
            item.id,
        );
        try {
            await apiFetch(path, options);
            return true;
        } catch (error) {
            setLists((current) => addItemToList(current, listId, item));
            toast.error(resolveErrorMessage(error));
            return false;
        }
    }

    async function toggleList(list) {
        if (busyListIds.has(list.id)) {
            return false;
        }
        const item = findListItem(kind, list, targetId);
        markBusy(list.id, true);
        try {
            if (item) {
                return await removeFromList(list.id, item);
            }
            return await addToList(list.id);
        } finally {
            markBusy(list.id, false);
        }
    }

    async function createListWithTarget(name) {
        const { path, options } = buildCreateFavoriteListRequest(kind, name);
        const data = await apiFetch(path, options);
        setLists((current) => [...(current ?? []), data.list]);
        markBusy(data.list.id, true);
        try {
            await addToList(data.list.id);
        } finally {
            markBusy(data.list.id, false);
        }
        return data.list;
    }

    return {
        lists,
        loadError,
        busyListIds,
        reload: loadLists,
        toggleList,
        createListWithTarget,
    };
}
