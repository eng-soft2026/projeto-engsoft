import { Star, Tag } from "lucide-react";
import { Card } from "../components/ui/card.jsx";
import { EmptyState } from "../components/ui/empty-state.jsx";
import { getCurrentUser } from "../modules/auth/guards.js";
import { HomeSection } from "../modules/home/components/home-section.jsx";
import { PopularDestinations } from "../modules/home/components/popular-destinations.jsx";
import { RecentSearches } from "../modules/home/components/recent-searches.jsx";
import { SearchForm } from "../modules/search/components/search-form.jsx";
import { homeService } from "../services/home-service.js";
import { searchHistoryService } from "../services/search-history-service.js";

async function loadRecentSearches(user) {
    if (!user) {
        return null;
    }
    const { items } = await searchHistoryService.listRecent(user);
    return items;
}

export default async function HomePage() {
    const user = await getCurrentUser();
    const [home, recentSearches] = await Promise.all([
        homeService.getHome(),
        loadRecentSearches(user),
    ]);

    return (
        <div className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-10">
            <section
                aria-labelledby="home-search-title"
                className="flex flex-col gap-4"
            >
                <div className="flex flex-col gap-1">
                    <h1
                        id="home-search-title"
                        className="text-foreground text-3xl font-bold"
                    >
                        Encontre sua hospedagem
                    </h1>
                    <p className="text-muted-foreground">
                        Hotéis e pousadas em todo o Brasil.
                    </p>
                </div>
                <Card>
                    <SearchForm />
                </Card>
            </section>
            {recentSearches && (
                <HomeSection id="recent-searches" title="Pesquisas recentes">
                    <RecentSearches searches={recentSearches} />
                </HomeSection>
            )}
            <HomeSection
                id="popular-destinations"
                title="Destinos populares"
                description="Os destinos com mais hospedagens concluídas."
            >
                <PopularDestinations destinations={home.popularDestinations} />
            </HomeSection>
            <HomeSection id="top-rated-hotels" title="Mais bem avaliados">
                {home.topRatedHotels.length === 0 && (
                    <EmptyState
                        icon={Star}
                        title="Ainda não há hotéis avaliados"
                        description="Os hotéis mais bem avaliados aparecem aqui quando houver avaliações."
                    />
                )}
            </HomeSection>
            <HomeSection id="offers" title="Ofertas">
                {home.offers.length === 0 && (
                    <EmptyState
                        icon={Tag}
                        title="Nenhuma oferta no momento"
                        description="As promoções dos hotéis aparecem aqui."
                    />
                )}
            </HomeSection>
        </div>
    );
}
