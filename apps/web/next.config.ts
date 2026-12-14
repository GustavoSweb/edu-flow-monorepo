import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pacotes do monorepo publicados como TypeScript puro.
  transpilePackages: ["@eduflow/contracts"],
  reactStrictMode: true,
  outputFileTracingIncludes: { "/practice-runtime/*": ["./node_modules/pyodide/*"] },
  async redirects() {
    return [{ source: "/minha-conta", destination: "/cursos", permanent: false }];
  },
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3333/api/v1";
    return ["/auth/:path*", "/me/instructor-application/:path*", "/me/enrollments/:path*", "/me/certificates/:path*", "/certificates/:path*", "/admin/instructor-applications/:path*", "/instructor/courses/:path*", "/admin/courses/:path*", "/courses/:path*", "/cart/:path*", "/orders/:path*", "/questions/:path*", "/me/assessments/:path*", "/me/performance/:path*", "/me/payouts/:path*", "/admin/refunds/:path*", "/admin/payouts/:path*", "/admin/connect-accounts/:path*"]
      .concat(["/admin/metrics", "/instructor/metrics", "/me/notifications/:path*", "/admin/users/:path*", "/admin/orders/:path*",
        "/me", "/me/data-export", "/me/deletion-request/:path*", "/admin/privacy/:path*", "/subscriptions/:path*"])
      .map((path) => ({ source: `/api${path}`, destination: `${apiUrl}${path}` }));
  },
};

export default nextConfig;
