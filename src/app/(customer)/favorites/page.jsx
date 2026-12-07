import { USER_ROLES } from "../../../constants/user-roles.js";
import { requirePageRole } from "../../../modules/auth/guards.js";
import {
    FavoriteListsView,
    FavoriteTabsNav,
} from "../../../modules/favorites/components/favorite-lists-view.jsx";
import {
    FAVORITE_KINDS,
    getTabKind,
    parseFavoriteTab,
} from "../../../modules/favorites/favorite-lists.js";
import { favoriteHotelListService } from "../../../services/favorite-hotel-list-service.js";
import { favoriteRoomListService } from "../../../services/favorite-room-list-service.js";

export const metadata = { title: "Favoritos | Reserva de Hotéis" };

const LIST_SERVICES = Object.freeze({
    [FAVORITE_KINDS.HOTEL]: favoriteHotelListService,
    [FAVORITE_KINDS.ROOM]: favoriteRoomListService,
});

export default async function CustomerFavoritesPage({ searchParams }) {
    const customer = await requirePageRole([USER_ROLES.CUSTOMER]);
    const tab = parseFavoriteTab(await searchParams);
    const kind = getTabKind(tab);
    const { lists } = await LIST_SERVICES[kind].listLists(customer);

    return (
        <section className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Favoritos
                </h1>
                <p className="text-muted-foreground text-sm">
                    Organize hotéis e quartos em listas separadas.
                </p>
            </header>
            <FavoriteTabsNav tab={tab} />
            <FavoriteListsView kind={kind} lists={lists} />
        </section>
    );
}
