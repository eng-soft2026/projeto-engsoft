import { buildSecurityHeaders } from "./src/config/security-headers.js";

const nextConfig = {
    async headers() {
        return [{ source: "/:path*", headers: buildSecurityHeaders() }];
    },
};

export default nextConfig;
