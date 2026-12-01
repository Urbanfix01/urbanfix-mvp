const normalizeBaseUrl = (value: string) => value.replace(/\/+$/, '');

export const PUBLIC_WEB_URL = normalizeBaseUrl(
  process.env.EXPO_PUBLIC_PUBLIC_WEB_URL || 'https://www.urbanfix.com.ar'
);

export const getPublicQuoteUrl = (quoteId: string, token: unknown) => {
  if (typeof token !== 'string' || !token.trim()) throw new Error('El presupuesto todavía no tiene un enlace para el cliente.');
  return `${PUBLIC_WEB_URL}/p/${encodeURIComponent(quoteId)}?token=${encodeURIComponent(token.trim())}`;
};
export const getPublicTechnicianProfileUrl = (technicianId: string) => `${PUBLIC_WEB_URL}/tecnicos/${technicianId}`;

export const getWebApiUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${PUBLIC_WEB_URL}${normalizedPath}`;
};

