"use client";

interface MarketplaceLink {
  id: string;
  platform: string;
  url: string;
  subtitle?: string;
}

interface Props {
  slug: string;
  links: MarketplaceLink[];
  onClose: () => void;
  onSaved?: (links: MarketplaceLink[]) => void;
  inline?: boolean;
}

export function MarketplaceEditor(_props: Props) {
  return null;
}
