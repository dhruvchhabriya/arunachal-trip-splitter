/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep PostgreSQL driver strictly on the Node.js server side.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
