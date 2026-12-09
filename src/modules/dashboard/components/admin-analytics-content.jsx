import { FormError } from "../../../components/ui/form-error.jsx";
import { logger, serializeError } from "../../../lib/logger.js";
import { adminAnalyticsService as defaultAnalyticsService } from "../../../services/admin-analytics-service.js";
import { AdminAnalyticsFilterForm } from "./admin-analytics-filter-form.jsx";
import { AdminAnalyticsView } from "./admin-analytics-view.jsx";

export const ADMIN_ANALYTICS_ERROR_MESSAGE =
    "Não foi possível carregar os gráficos. Atualize a página para tentar novamente.";

export async function AdminAnalyticsContent({
    admin,
    filters = {},
    periodError,
    analyticsService = defaultAnalyticsService,
}) {
    try {
        const analytics = await analyticsService.getAnalytics(admin, filters);
        return (
            <div className="flex flex-col gap-6">
                <AdminAnalyticsFilterForm
                    filters={filters}
                    period={analytics.period}
                    periodError={periodError}
                />
                <AdminAnalyticsView analytics={analytics} />
            </div>
        );
    } catch (error) {
        logger.error("Admin analytics failed to load", {
            error: serializeError(error),
        });
        return <FormError message={ADMIN_ANALYTICS_ERROR_MESSAGE} />;
    }
}
