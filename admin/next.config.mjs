/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Keep the ffmpeg binary path intact for the thumbnail route (Node runtime).
    serverComponentsExternalPackages: ['ffmpeg-static'],
  },
};

export default nextConfig;
