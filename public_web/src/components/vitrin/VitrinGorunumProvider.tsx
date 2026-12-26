"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  normalizeProductCardSize,
  normalizeVitrinTemplate,
  vitrinGorunumGuncellemesiniDinle,
  type ProductCardSize,
  type VitrinTemplateId,
} from "@/lib/vitrinGorunumSablonu";

export interface VitrinGorunumDegerleri {
  vitrinTemplate: VitrinTemplateId;
  productCardSize: ProductCardSize;
  heroImage: string;
}

interface VitrinGorunumContextValue extends VitrinGorunumDegerleri {
  guncelle: (detail: Partial<VitrinGorunumDegerleri>) => void;
}

const VitrinGorunumContext = createContext<VitrinGorunumContextValue | null>(null);

export function VitrinGorunumProvider({
  vitrinTemplate,
  productCardSize,
  heroImage,
  children,
}: VitrinGorunumDegerleri & { children: React.ReactNode }) {
  const [override, setOverride] = useState<Partial<VitrinGorunumDegerleri>>({});
  const [oncekiProps, setOncekiProps] = useState({
    vitrinTemplate,
    productCardSize,
    heroImage,
  });
  if (
    oncekiProps.vitrinTemplate !== vitrinTemplate ||
    oncekiProps.productCardSize !== productCardSize ||
    oncekiProps.heroImage !== heroImage
  ) {
    setOncekiProps({ vitrinTemplate, productCardSize, heroImage });
    setOverride({});
  }

  const degerler = useMemo<VitrinGorunumDegerleri>(
    () => ({
      vitrinTemplate: override.vitrinTemplate
        ? normalizeVitrinTemplate(override.vitrinTemplate)
        : normalizeVitrinTemplate(vitrinTemplate),
      productCardSize: override.productCardSize
        ? normalizeProductCardSize(override.productCardSize)
        : normalizeProductCardSize(productCardSize),
      heroImage:
        typeof override.heroImage === "string"
          ? override.heroImage
          : String(heroImage || ""),
    }),
    [override, vitrinTemplate, productCardSize, heroImage],
  );

  const guncelle = useCallback((detail: Partial<VitrinGorunumDegerleri>) => {
    setOverride((onceki) => ({ ...onceki, ...detail }));
  }, []);

  useEffect(() => vitrinGorunumGuncellemesiniDinle(guncelle), [guncelle]);

  const value = useMemo(
    () => ({ ...degerler, guncelle }),
    [degerler, guncelle],
  );

  return (
    <VitrinGorunumContext.Provider value={value}>
      {children}
    </VitrinGorunumContext.Provider>
  );
}

export function useVitrinGorunum(): VitrinGorunumContextValue | null {
  return useContext(VitrinGorunumContext);
}
