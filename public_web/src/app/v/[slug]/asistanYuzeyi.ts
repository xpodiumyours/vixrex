export type AsistanYuzeyGirdisi = {
  masaustu: boolean;
  genisEkran: boolean;
  acik: boolean;
  haritaAcik: boolean;
  mobilGecmisAcik: boolean;
};

export type AsistanYuzeyi = {
  telefonCubugu: boolean;
  panelKutusu: boolean;
  govde: "sohbet";
  detayAcik: boolean;
};

export function alanSecimiPaneliAcarMi(): boolean {
  return true;
}

export function asistanYuzeyi(girdi: AsistanYuzeyGirdisi): AsistanYuzeyi {
  const panelAcik = girdi.masaustu
    ? girdi.acik
    : girdi.mobilGecmisAcik || girdi.haritaAcik;

  return {
    telefonCubugu: false,
    panelKutusu: panelAcik,
    govde: "sohbet",
    detayAcik: girdi.haritaAcik,
  };
}
