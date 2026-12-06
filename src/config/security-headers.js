export const CSP_EXTERNAL_ORIGINS = Object.freeze({
    cloudinaryImages: "https://res.cloudinary.com",
    cloudinaryUpload: "https://api.cloudinary.com",
    openStreetMapTiles: "https://tile.openstreetmap.org",
    stripeJs: "https://js.stripe.com",
    stripeApi: "https://api.stripe.com",
    stripeHooks: "https://hooks.stripe.com",
});

export const CSP_HEADER_NAME = "Content-Security-Policy-Report-Only";
export const HSTS_VALUE = "max-age=63072000; includeSubDomains";

function isProductionEnvironment() {
    return process.env.NODE_ENV === "production";
}

export function buildContentSecurityPolicyDirectives({
    isProduction = isProductionEnvironment(),
} = {}) {
    const origins = CSP_EXTERNAL_ORIGINS;
    const developmentScripts = isProduction ? [] : ["'unsafe-eval'"];
    return {
        "default-src": ["'self'"],
        "base-uri": ["'self'"],
        "object-src": ["'none'"],
        "form-action": ["'self'"],
        "frame-ancestors": ["'none'"],
        "script-src": [
            "'self'",
            "'unsafe-inline'",
            ...developmentScripts,
            origins.stripeJs,
        ],
        "style-src": ["'self'", "'unsafe-inline'"],
        "img-src": [
            "'self'",
            "data:",
            "blob:",
            origins.cloudinaryImages,
            origins.openStreetMapTiles,
        ],
        "font-src": ["'self'", "data:"],
        "connect-src": ["'self'", origins.cloudinaryUpload, origins.stripeApi],
        "frame-src": [origins.stripeJs, origins.stripeHooks],
        "worker-src": ["'self'", "blob:"],
    };
}

export function buildContentSecurityPolicy(options) {
    return Object.entries(buildContentSecurityPolicyDirectives(options))
        .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
        .join("; ");
}

export function buildSecurityHeaders({
    isProduction = isProductionEnvironment(),
} = {}) {
    const headers = [
        {
            key: CSP_HEADER_NAME,
            value: buildContentSecurityPolicy({ isProduction }),
        },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        {
            key: "Permissions-Policy",
            value: `camera=(), microphone=(), geolocation=(self), payment=(self "${CSP_EXTERNAL_ORIGINS.stripeJs}")`,
        },
    ];
    if (isProduction) {
        headers.push({ key: "Strict-Transport-Security", value: HSTS_VALUE });
    }
    return headers;
}
