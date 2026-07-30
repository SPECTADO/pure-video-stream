/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  transpilePackages: ["@spectado/types"],
};

module.exports = nextConfig;
