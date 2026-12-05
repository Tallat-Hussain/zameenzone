export function generatePropertySvgDataUri(params: {
  title: string;
  subType: string;
  city: string;
  accent?: string;
}): string {
  const palette: Record<string, { bg: string; roof: string; wall: string }> = {
    HOUSE: { bg: "#E7F2EE", roof: "#0B4F3E", wall: "#FFFFFF" },
    FLAT: { bg: "#EEF2F6", roof: "#1E3A5F", wall: "#F8FAFC" },
    APARTMENT: { bg: "#EEF2F6", roof: "#1E3A5F", wall: "#F8FAFC" },
    RESIDENTIAL_PLOT: { bg: "#F4EFE6", roof: "#C4872C", wall: "#FDFBF7" },
    COMMERCIAL_PLOT: { bg: "#F4EFE6", roof: "#8C5A16", wall: "#FDFBF7" },
    SHOP: { bg: "#EDF5F2", roof: "#0B4F3E", wall: "#FFFFFF" },
    OFFICE: { bg: "#EBF1F6", roof: "#0F172A", wall: "#FFFFFF" },
  };
  const colors = palette[params.subType] ?? { bg: "#EBF3F0", roof: "#0B4F3E", wall: "#FFFFFF" };
  const safeCity = params.city.replace(/[<>&"]/g, "");
  const safeType = params.subType.replace(/_/g, " ").replace(/[<>&"]/g, "");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
    <rect width="800" height="500" fill="${colors.bg}"/>
    <circle cx="670" cy="95" r="44" fill="#C4872C" opacity="0.22"/>
    <rect x="0" y="385" width="800" height="115" fill="#0B4F3E" opacity="0.1"/>
    <polygon points="210,235 400,115 590,235" fill="${colors.roof}"/>
    <rect x="240" y="235" width="320" height="165" rx="6" fill="${colors.wall}" stroke="#CBD5E1" stroke-width="3"/>
    <rect x="365" y="300" width="70" height="100" rx="4" fill="#C4872C"/>
    <rect x="272" y="270" width="64" height="54" rx="4" fill="#CBD5E1"/>
    <rect x="464" y="270" width="64" height="54" rx="4" fill="#CBD5E1"/>
    <rect x="32" y="32" width="180" height="32" rx="16" fill="#0B4F3E"/>
    <text x="122" y="53" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#FFFFFF">${safeType}</text>
    <text x="400" y="455" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700" fill="#0F172A">ZAMEENZONE • ${safeCity}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
