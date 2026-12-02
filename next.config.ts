import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Only the store's public gallery uploads may be resized remotely. Do not
    // follow redirects or make requests to local/private network addresses.
    remotePatterns: [{ protocol: "https", hostname: "assets-2-prod.whop.com", port: "", pathname: "/public/uploads/*/*/image.*", search: "" }],
    maximumRedirects: 0,
    dangerouslyAllowLocalIP: false,
  },
};

export default nextConfig;
