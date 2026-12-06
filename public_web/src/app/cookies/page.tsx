import { permanentRedirect } from "next/navigation";

export default function CookiesRedirectPage() {
  permanentRedirect("/privacy");
}
