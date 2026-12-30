import { toE164 } from "@/lib/phone";

/** The text sent to a customer to confirm an order. */
export function confirmationMessage(input: {
  customerName: string;
  businessName: string;
  reference: string;
  total: string;
}): string {
  return `Bonjour ${input.customerName}, ici ${input.businessName}. Pouvez-vous confirmer votre commande ${input.reference} d'un montant de ${input.total}, à régler à la livraison ? Répondez OUI pour confirmer. Merci !`;
}

/** Opens WhatsApp on the agent's device with the message ready. Works without any provider. */
export function whatsappLink(phone: string, text: string): string | null {
  const number = toE164(phone);
  return number ? `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : null;
}
