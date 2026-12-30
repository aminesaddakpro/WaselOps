import type { Metadata } from "next";
import { ContactForm, ContactInfo } from "@/components/marketing/contact-form";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contactez l'équipe WaselOps : produit, tarifs, intégrations ou support.",
};

export default function ContactPage() {
  return (
    <section className="bg-[var(--background)] py-14 sm:py-20">
      <div className="mx-auto grid w-full max-w-5xl gap-10 px-5 lg:grid-cols-[1fr_0.8fr]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Contact</p>
          <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.03em] sm:text-[38px]">
            Parlons de votre opération COD.
          </h1>
          <p className="mt-3 mb-7 max-w-lg text-[14px] leading-relaxed text-[var(--foreground-muted)]">
            Une question sur le produit, un besoin d&apos;intégration avec votre transporteur, ou simplement envie de voir
            WaselOps sur vos données : écrivez-nous.
          </p>
          <ContactForm />
        </div>
        <div className="lg:pt-24">
          <ContactInfo />
        </div>
      </div>
    </section>
  );
}
