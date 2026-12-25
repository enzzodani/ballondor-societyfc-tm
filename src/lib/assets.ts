/**
 * Mapeamento dos assets oficiais do SocietyFC (copiados de App-Fut/assets para public/assets).
 */

export function resolvePlayerIconSrc(icon?: string | null): string | null {
  if (!icon) return null;
  const trimmed = icon.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  if (trimmed.startsWith("assets/")) {
    return `/${trimmed}`;
  }
  if (trimmed.includes(".png") || trimmed.includes(".webp") || trimmed.includes(".jpg")) {
    return `/assets/players_icons/${trimmed}`;
  }
  return null;
}

export function resolveGoalSoundSrc(goalSoundUrl?: string | null): string {
  if (!goalSoundUrl || !goalSoundUrl.trim()) {
    return "/assets/audio/default_goal.mp3";
  }
  const options = goalSoundUrl
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (options.length === 0) {
    return "/assets/audio/default_goal.mp3";
  }
  const chosen = options[Math.floor(Math.random() * options.length)];
  if (chosen.startsWith("http://") || chosen.startsWith("https://") || chosen.startsWith("/")) {
    return chosen;
  }
  if (chosen.startsWith("assets/")) {
    return `/${chosen}`;
  }
  return `/assets/audio/${chosen}`;
}

export function getCategoryBadgeSrc(slug: string): string {
  switch (slug) {
    case "ballon-dor":
      return "/assets/badges/bola_de_ouro.png";
    case "luva-de-ouro":
      return "/assets/badges/luva_de_ouro.png";
    case "chuteira-de-ouro":
      return "/assets/badges/chuteira_de_ouro.png";
    case "garcom-de-ouro":
      return "/assets/icons/garçom.png";
    case "revelacao":
      return "/assets/icons/talismã.png";
    case "melhor-casa":
      return "/assets/icons/dono_da_bola.png";
    case "melhor-estrangeiro":
      return "/assets/icons/mago.png";
    default:
      return "/assets/icons/taça.png";
  }
}

export function getMedalSrc(rank: number): string | null {
  if (rank === 1) return "/assets/icons/medalha_1.png";
  if (rank === 2) return "/assets/icons/medalha_2.png";
  if (rank === 3) return "/assets/icons/medalha_3.png";
  return null;
}

/**
 * Cores da pílula de rating idênticas ao AppColors.ratingPill do SocietyFC.
 */
export function getRatingPillClass(rating: number): string {
  if (rating >= 8.5) return "bg-[#1d4ed8] text-white";
  if (rating >= 7.0) return "bg-[#16a34a] text-white";
  if (rating >= 6.0) return "bg-[#ca8a04] text-white";
  return "bg-[#dc2626] text-white";
}
