import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Lets a phone on the same Wi-Fi reach the dev server at its LAN IP (needed
  // to demo cross-device resume against a real second device, not just a
  // second browser tab). Next.js blocks dev-server requests from any origin
  // other than localhost by default; update this if your machine's LAN IP
  // changes (run `ipconfig getifaddr en0` to check).
  allowedDevOrigins: ["192.168.1.179"],
};

export default nextConfig;
