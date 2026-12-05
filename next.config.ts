import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
  experimental: {
    serverActions: { bodySizeLimit: "60mb" }, // product video uploads from the admin
  },
  async redirects() {
    return [
      // The old INKOT domain now sends everyone to kotaregh.com, keeping the page they asked for.
      { source: "/:path*", has: [{ type: "host", value: "(www\\.)?inkotgh\\.com" }], destination: "https://www.kotaregh.com/:path*", permanent: true },
      { source: "/help/delivery", destination: "/pages/shipping-policy", permanent: true },
      { source: "/help/returns", destination: "/pages/return-policy", permanent: true },
      { source: "/help/terms", destination: "/pages/terms-and-conditions", permanent: true },
      { source: "/help/privacy", destination: "/pages/privacy-policy", permanent: true },
      { source: "/help/about", destination: "/pages/about", permanent: true },
      { source: "/contact", destination: "/pages/contact", permanent: true },
      { source: "/faqs", destination: "/pages/faqs", permanent: true },
      { source: "/faq", destination: "/pages/faqs", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
