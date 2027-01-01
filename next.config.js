/**
 * Direcciones antiguas del portal. Van aquí y no en páginas con redirect(): bajo un loading.tsx
 * la redirección llega en el cliente y React rompe la pantalla.
 */
const portalRedirects = [
  ['/metodologia', '/metodologia/resumen'],
  ['/metodologia/microciclos', '/metodologia/ciclos'],
  ['/metodologia/planograma', '/metodologia/ciclos'],
  ['/club/datos', '/club'],
  ['/club/redes', '/club'],
  ['/club/redes/editar', '/club/datos/editar'],
  ['/club/organigrama/editar', '/club/organigrama?edit=1'],
  ['/club/staff/categorias', '/club/staff'],
  ['/club/estructura/nuevo', '/club/estructura?create=1'],
  ['/club/estructura/:id', '/club/estructura?person=:id'],
  ['/club/estructura/:id/editar', '/club/estructura?person=:id&edit=1'],
  ['/club/staff/nuevo', '/club/staff?create=1'],
  ['/club/staff/:id', '/club/staff?person=:id'],
  ['/club/staff/:id/editar', '/club/staff?person=:id&edit=1'],
  ['/club/material/nuevo', '/club/material?create=1'],
  ['/club/material/:id((?!recibis)[^/]+)', '/club/material?material=:id'],
  ['/club/material/:id((?!recibis)[^/]+)/editar', '/club/material?material=:id&edit=1'],
  ['/club/instalaciones/nuevo', '/club/instalaciones?create=1'],
  ['/club/instalaciones/:id', '/club/instalaciones?facility=:id'],
  ['/club/instalaciones/:id/editar', '/club/instalaciones?facility=:id&edit=1'],
  ['/cantera/equipos/equipo/:id', '/cantera/equipos?team=:id'],
  ['/cantera/equipos/equipo/:id/editar', '/cantera/equipos?team=:id&edit=1'],
  ['/cantera/equipos/:category/nuevo', '/cantera/equipos?create=1&category=:category'],
  ['/cantera/jugadores/:id((?!nuevo)[^/]+)', '/cantera/jugadores?player=:id'],
  ['/cantera/jugadores/:id((?!nuevo)[^/]+)/editar', '/cantera/jugadores?player=:id'],
].map(([source, destination]) => ({
  source: `/portal${source}`,
  destination: `/portal${destination}`,
  permanent: false,
}));

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    optimizePackageImports: ['lucide-react'],
    // Vercel admite 4,5 MB por petición; el valor por defecto de Next es 1 MB.
    serverActions: { bodySizeLimit: '4mb' },
  },
  async redirects() {
    return portalRedirects;
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co', pathname: '/storage/v1/object/public/**' },
      { protocol: 'https', hostname: 'placehold.co', pathname: '/**' },
      { protocol: 'https', hostname: 'ae-pic-a1.aliexpress-media.com', pathname: '/**' },
      { protocol: 'https', hostname: 'ae01.alicdn.com', pathname: '/**' },
      { protocol: 'https', hostname: 'ae02.alicdn.com', pathname: '/**' },
      { protocol: 'https', hostname: 'ae03.alicdn.com', pathname: '/**' },
      { protocol: 'https', hostname: 'ae04.alicdn.com', pathname: '/**' },
      { protocol: 'https', hostname: 'm.media-amazon.com', pathname: '/**' },
      { protocol: 'https', hostname: 'img.kwcdn.com', pathname: '/**' },
      { protocol: 'https', hostname: 'img-eu.kwcdn.com', pathname: '/**' },
    ],
  },
};

module.exports = nextConfig;
