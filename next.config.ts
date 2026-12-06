import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cupones y descuentos ahora viven juntos en Promociones, y el banner y los
  // testimonios dentro de Portada y reseñas (rediseño 2026-12); los enlaces
  // viejos siguen llevando al lugar correcto.
  async redirects() {
    return [
      { source: "/cupones", destination: "/promociones", permanent: true },
      { source: "/descuentos", destination: "/promociones?tab=descuentos", permanent: true },
      { source: "/banner", destination: "/inicio?tab=banner", permanent: true },
      { source: "/testimonios", destination: "/inicio?tab=resenas", permanent: true },
      // Los métodos de envío ahora viven en Ajustes · Envíos y guías.
      { source: "/metodos-envio", destination: "/envios-automatizados", permanent: true },
    ];
  },
};

export default nextConfig;
