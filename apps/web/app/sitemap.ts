export default function sitemap() {
  return [
    "",
    "/method",
    "/hall",
    "/models",
    "/models/compare",
    "/about",
    "/privacy",
    "/terms",
    "/grievance",
    "/legal/licences",
  ].map((path) => ({
    url: (process.env.FRONTEND_ORIGIN || "http://localhost:3000") + path,
  }));
}
