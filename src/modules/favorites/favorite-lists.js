import { HOTEL_STATUSES } from "../../constants/hotel-statuses.js";

export const FAVORITE_KINDS = Object.freeze({
    HOTEL: "hotel",
    ROOM: "room",
});

export const FAVORITE_TABS = Object.freeze({
    HOTELS: "hotels",
    ROOMS: "rooms",
});

export const FAVORITES_PATH = "/favorites";

function buildHotelHref(hotelId) {
    return `/hotels/${encodeURIComponent(hotelId)}`;
}

function buildRoomHref(roomId) {
    return `/rooms/${encodeURIComponent(roomId)}`;
}

const FAVORITE_KIND_CONFIG = Object.freeze({
    [FAVORITE_KINDS.HOTEL]: Object.freeze({
        listsPath: "/api/favorite-hotel-lists",
        targetField: "hotelId",
    }),
    [FAVORITE_KINDS.ROOM]: Object.freeze({
        listsPath: "/api/favorite-room-lists",
        targetField: "roomId",
    }),
});

export const FAVORITE_TAB_OPTIONS = Object.freeze([
    Object.freeze({
        value: FAVORITE_TABS.HOTELS,
        label: "Hotéis",
        kind: FAVORITE_KINDS.HOTEL,
    }),
    Object.freeze({
        value: FAVORITE_TABS.ROOMS,
        label: "Quartos",
        kind: FAVORITE_KINDS.ROOM,
    }),
]);

function getKindConfig(kind) {
    const config = FAVORITE_KIND_CONFIG[kind];
    if (!config) {
        throw new TypeError(`Unknown favorite kind: ${kind}`);
    }
    return config;
}

export function getFavoriteListsPath(kind) {
    return getKindConfig(kind).listsPath;
}

export function buildAddFavoriteRequest(kind, listId, targetId) {
    const { listsPath, targetField } = getKindConfig(kind);
    return {
        path: `${listsPath}/${encodeURIComponent(listId)}/items`,
        options: { method: "POST", body: { [targetField]: targetId } },
    };
}

export function buildRemoveFavoriteRequest(kind, listId, itemId) {
    const { listsPath } = getKindConfig(kind);
    return {
        path: `${listsPath}/${encodeURIComponent(listId)}/items/${encodeURIComponent(itemId)}`,
        options: { method: "DELETE" },
    };
}

export function buildCreateFavoriteListRequest(kind, name) {
    return {
        path: getFavoriteListsPath(kind),
        options: { method: "POST", body: { name } },
    };
}

function getItemTargetId(kind, item) {
    return item[getKindConfig(kind).targetField];
}

export function findListItem(kind, list, targetId) {
    return (
        list.items.find((item) => getItemTargetId(kind, item) === targetId) ??
        null
    );
}

export function isTargetFavorited(kind, lists, targetId) {
    return lists.some((list) => findListItem(kind, list, targetId) !== null);
}

function updateList(lists, listId, update) {
    return lists.map((list) => (list.id === listId ? update(list) : list));
}

export function addItemToList(lists, listId, item) {
    return updateList(lists, listId, (list) => ({
        ...list,
        items: [...list.items, item],
    }));
}

export function removeItemFromList(lists, listId, itemId) {
    return updateList(lists, listId, (list) => ({
        ...list,
        items: list.items.filter((item) => item.id !== itemId),
    }));
}

export function replaceListItem(lists, listId, itemId, nextItem) {
    return updateList(lists, listId, (list) => ({
        ...list,
        items: list.items.map((item) => (item.id === itemId ? nextItem : item)),
    }));
}

export function buildPendingItem(kind, listId, targetId) {
    return {
        id: `pending-${listId}-${targetId}`,
        listId,
        [getKindConfig(kind).targetField]: targetId,
        isPending: true,
    };
}

export function parseFavoriteTab(searchParams) {
    const value = searchParams?.tab;
    const tab = Array.isArray(value) ? value[0] : value;
    return tab === FAVORITE_TABS.ROOMS
        ? FAVORITE_TABS.ROOMS
        : FAVORITE_TABS.HOTELS;
}

export function getTabKind(tab) {
    return tab === FAVORITE_TABS.ROOMS
        ? FAVORITE_KINDS.ROOM
        : FAVORITE_KINDS.HOTEL;
}

export function buildFavoritesHref(tab) {
    return `${FAVORITES_PATH}?tab=${encodeURIComponent(tab)}`;
}

export function isFavoriteItemAvailable(kind, item) {
    const isHotelPublished = item.hotelStatus === HOTEL_STATUSES.PUBLISHED;
    if (kind === FAVORITE_KINDS.ROOM) {
        return isHotelPublished && item.isRoomActive === true;
    }
    return isHotelPublished;
}

export function describeFavoriteItem(kind, item) {
    if (kind === FAVORITE_KINDS.ROOM) {
        return {
            title: `Quarto ${item.roomNumber} · ${item.roomTypeName}`,
            subtitle: `${item.hotelName} · ${item.unitName}`,
            href: buildRoomHref(item.roomId),
        };
    }
    return {
        title: item.hotelName,
        subtitle: null,
        href: buildHotelHref(item.hotelId),
    };
}

export function formatFavoriteCount(count) {
    return count === 1 ? "1 item" : `${count} itens`;
}
