"use client";

import { useEffect } from "react";
import InvoiceToProducts from "@/components/owner/InvoiceToProducts";

export default function FaturaTestPage() {
  useEffect(() => {
    document.title = "Fatura Okuma Önizleme";
  }, []);

  return (
    <div className="min-h-screen bg-[#040A18] text-[#F8FAFC] p-4 sm:p-6 lg:p-8">
      <title>Fatura Okuma Önizleme</title>
      <header className="max-w-7xl mx-auto mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          Fatura Okuma Önizleme
        </h1>
      </header>
      <main className="max-w-7xl mx-auto">
        <InvoiceToProducts
          storeSlug="kiralik-aymira-giyim"
          categories={[]}
          onUploaded={async () => {}}
        />
      </main>
    </div>
  );
}
