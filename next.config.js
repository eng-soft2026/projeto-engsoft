import { buildSecurityHeaders } from "./src/config/security-headers.js";

const nextConfig = {
    output: "standalone",
    async headers() {
        return [{ source: "/:path*", headers: buildSecurityHeaders() }];
    },
};

export default nextConfig;
