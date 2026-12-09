export function buildAppUrl(path, env = process.env) {
    if (!env.AUTH_URL) {
        throw new Error("AUTH_URL is not defined");
    }
    return new URL(path, env.AUTH_URL).toString();
}
