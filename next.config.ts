import type { NextConfig } from "next";

// Lets a phone on the same Wi-Fi reach the dev server at its LAN IP (needed
// to demo cross-device resume against a real second device, not just a
// second browser tab). Next.js blocks dev-server requests from any origin
// other than localhost by default, so opt in with your machine's LAN IP:
//   DEV_LAN_ORIGIN=$(ipconfig getifaddr en0) npm run dev
const lanOrigin = process.env.DEV_LAN_ORIGIN;

const nextConfig: NextConfig = {
  ...(lanOrigin ? { allowedDevOrigins: [lanOrigin] } : {}),
};

export default nextConfig;
