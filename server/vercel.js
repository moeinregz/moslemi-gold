import app from "./index.js";

export default function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/store" && url.searchParams.has("__store_path")) {
    const pathname = url.searchParams.get("__store_path");
    const query = url.searchParams;
    query.delete("__store_path");
    // Keep the original escaped product slug and query when the platform rewrites the URL.
    req.url = "/" + pathname.replace(/^\/+/, "") + (query.size ? "?" + query : "");
  }
  return app(req, res);
}
