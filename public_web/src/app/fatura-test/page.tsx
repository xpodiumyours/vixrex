"use client";

import { useEffect } from "react";
import InvoiceToProducts from "@/components/owner/InvoiceToProducts";

export default function FaturaTestPage() {
  useEffect(() => {
    document.title = "Vixrex — 3D Sinematik Fatura Akışı";
  }, []);

  return (
    <div className="min-h-screen bg-[#040A18] text-[#F8FAFC] px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      <title>Vixrex — 3D Sinematik Fatura Akışı</title>
      <main className="max-w-7xl mx-auto">
        <InvoiceToProducts
          storeSlug="kiralik-aymira-giyim"
          categories={[]}
          onUploaded={async () => {}}
          ornekModu
        />
      </main>
    </div>
  );
}
