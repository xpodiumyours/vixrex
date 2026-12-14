import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { VitrinSubpageHeader } from "@/components/VitrinSubpageHeader";
import BookingWizardClient from "./BookingWizardClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getStoreData(slug: string) {
  const { data: store, error } = await supabase
    .from("stores")
    .select("slug, name, logo_url, offerings, status")
    .eq("slug", slug)
    .eq("is_published", true)
    .single();

  if (error || !store) return null;

  const { data: bookingSettings } = await supabase
    .from("booking_settings")
    .select("is_enabled")
    .eq("store_slug", slug)
    .maybeSingle();

  return {
    store,
    isBookingEnabled: bookingSettings?.is_enabled ?? false,
  };
}

export default async function BookingPage(props: PageProps) {
  const params = await props.params;
  const data = await getStoreData(params.slug);
  if (!data || !data.isBookingEnabled) notFound();

  return (
    <div className="vixrex-koyu-yuzey min-h-screen bg-[#050B1A] bg-[radial-gradient(circle_at_50%_-10%,rgba(20,125,255,0.16),transparent_36rem)] px-4 py-6 text-[#F7FBFF] sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
        <VitrinSubpageHeader
          storeName={data.store.name}
          storeSlug={data.store.slug}
          storeLogoUrl={data.store.logo_url}
          sectionLabel="Online Randevu"
          primaryLabel="← Vitrine Dön"
        />

        <BookingWizardClient store={data.store} />
      </div>
    </div>
  );
}
