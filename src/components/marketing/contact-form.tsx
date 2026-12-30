"use client";

import * as React from "react";
import { Mail, MessageSquare, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, NativeSelect } from "@/components/ui/input";

export function ContactForm() {
  const [sent, setSent] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  if (sent) {
    return (
      <div className="rounded-[14px] border border-success-100 bg-success-50 p-6">
        <h2 className="text-[16px] font-semibold text-success-700">Message envoyé</h2>
        <p className="mt-1.5 text-[13px] text-success-700">
          Merci. Nous revenons vers vous sous 24 heures ouvrées. En attendant, vous pouvez créer un compte gratuitement.
        </p>
      </div>
    );
  }

  return (
    <form
      className="space-y-3.5"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        setPending(true);
        try {
          const res = await fetch("/api/contact", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: data.get("name"),
              email: data.get("email"),
              subject: data.get("subject"),
              message: data.get("message"),
            }),
          });
          if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(body.error ?? "Envoi impossible.");
          }
          setSent(true);
        } catch (err) {
          toast.error((err as Error).message);
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Nom" htmlFor="cName" required>
          <Input id="cName" name="name" autoComplete="name" minLength={2} maxLength={120} required />
        </Field>
        <Field label="Email" htmlFor="cEmail" required>
          <Input id="cEmail" name="email" type="email" autoComplete="email" required />
        </Field>
      </div>
      <Field label="Sujet" htmlFor="cSubject" required>
        <NativeSelect id="cSubject" name="subject" required>
          <option>Question sur le produit</option>
          <option>Tarifs et abonnement</option>
          <option>Intégration transporteur</option>
          <option>Support technique</option>
          <option>Autre</option>
        </NativeSelect>
      </Field>
      <Field label="Message" htmlFor="cMessage" required>
        <Textarea id="cMessage" name="message" rows={6} minLength={10} maxLength={4000} required placeholder="Décrivez votre besoin…" />
      </Field>
      <Button type="submit" loading={pending} className="w-full">
        Envoyer le message
      </Button>
      <p className="text-[11.5px] leading-relaxed text-[var(--foreground-muted)]">
        Nous n&apos;utilisons votre message que pour vous répondre. Aucune inscription à une newsletter n&apos;est effectuée.
      </p>
    </form>
  );
}

export function ContactInfo() {
  return (
    <div className="space-y-4">
      {[
        { icon: Mail, title: "Email", value: "contact@waselops.example", hint: "Réponse sous 24 h ouvrées" },
        { icon: MessageSquare, title: "Support client", value: "Depuis votre espace → Support", hint: "Suivi de chaque demande" },
        { icon: MapPin, title: "Localisation", value: "Casablanca, Maroc", hint: "Équipe basée au Maroc" },
      ].map((c) => (
        <div key={c.title} className="flex gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-50 text-brand-600">
            <c.icon className="size-4" />
          </span>
          <div>
            <p className="text-[12px] font-medium text-[var(--foreground-muted)]">{c.title}</p>
            <p className="text-[13.5px] font-medium">{c.value}</p>
            <p className="text-[11.5px] text-ink-400">{c.hint}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
