import { networkInterfaces } from "os";
import type { NextConfig } from "next";

// Lets a phone on the same Wi-Fi reach the dev server at this machine's LAN
// IP (needed to demo cross-device resume against a real second device, not
// just a second browser tab). Next.js blocks dev-server requests from any
// origin other than localhost by default, so allow every non-internal IPv4
// address the machine currently has rather than guessing which interface is
// the right one. allowedDevOrigins only affects `next dev`.
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter((address) => address.family === "IPv4" && !address.internal)
  .map((address) => address.address);

const nextConfig: NextConfig = {
  ...(lanAddresses.length > 0 ? { allowedDevOrigins: lanAddresses } : {}),
};

export default nextConfig;
