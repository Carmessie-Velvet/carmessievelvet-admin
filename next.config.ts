import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cupones y descuentos ahora viven juntos en Promociones (rediseño 2026-12);
  // los enlaces viejos siguen llevando al lugar correcto.
  async redirects() {
    return [
      { source: "/cupones", destination: "/promociones", permanent: true },
      { source: "/descuentos", destination: "/promociones?tab=descuentos", permanent: true },
    ];
  },
};

export default nextConfig;
