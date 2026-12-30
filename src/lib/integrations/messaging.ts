import "server-only";
import { integrations } from "@/lib/env";

/**
 * Messaging abstraction for order confirmation (WhatsApp / SMS).
 * When no provider is configured the message is recorded as a simulated delivery, explicitly
 * flagged `simulated: true`, and the UI shows "Mode démo — message non envoyé".
 */

export type MessageChannel = "WHATSAPP" | "SMS";

export type SendMessageInput = {
  to: string; // E.164 phone
  body: string;
  channel: MessageChannel;
};

export type SendMessageResult = {
  ok: boolean;
  simulated: boolean;
  provider: string;
  externalId?: string;
  error?: string;
};

export interface MessagingAdapter {
  channel: MessageChannel;
  provider: string;
  isConfigured(): boolean;
  send(input: SendMessageInput): Promise<SendMessageResult>;
}

class WhatsAppAdapter implements MessagingAdapter {
  channel: MessageChannel = "WHATSAPP";
  provider = "WhatsApp Cloud API";

  isConfigured(): boolean {
    return integrations.whatsapp;
  }

  async send(input: SendMessageInput): Promise<SendMessageResult> {
    if (!this.isConfigured()) {
      return { ok: true, simulated: true, provider: this.provider };
    }
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: input.to.replace(/^\+/, ""),
          type: "text",
          text: { body: input.body },
        }),
      });
      if (!res.ok) {
        return { ok: false, simulated: false, provider: this.provider, error: `HTTP ${res.status}` };
      }
      const data = (await res.json()) as { messages?: { id: string }[] };
      return { ok: true, simulated: false, provider: this.provider, externalId: data.messages?.[0]?.id };
    } catch (error) {
      return { ok: false, simulated: false, provider: this.provider, error: (error as Error).message };
    }
  }
}

class SmsAdapter implements MessagingAdapter {
  channel: MessageChannel = "SMS";
  provider = "SMS HTTP";

  isConfigured(): boolean {
    return integrations.sms;
  }

  async send(input: SendMessageInput): Promise<SendMessageResult> {
    if (!this.isConfigured()) {
      return { ok: true, simulated: true, provider: this.provider };
    }
    try {
      const res = await fetch(process.env.SMS_API_URL!, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.SMS_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: process.env.SMS_SENDER,
          to: input.to,
          message: input.body,
        }),
      });
      if (!res.ok) {
        return { ok: false, simulated: false, provider: this.provider, error: `HTTP ${res.status}` };
      }
      return { ok: true, simulated: false, provider: this.provider };
    } catch (error) {
      return { ok: false, simulated: false, provider: this.provider, error: (error as Error).message };
    }
  }
}

const adapters: Record<MessageChannel, MessagingAdapter> = {
  WHATSAPP: new WhatsAppAdapter(),
  SMS: new SmsAdapter(),
};

export function getMessagingAdapter(channel: MessageChannel): MessagingAdapter {
  return adapters[channel];
}

export function messagingStatus() {
  return {
    whatsapp: { configured: adapters.WHATSAPP.isConfigured(), provider: adapters.WHATSAPP.provider },
    sms: { configured: adapters.SMS.isConfigured(), provider: adapters.SMS.provider },
  };
}

