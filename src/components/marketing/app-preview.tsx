import { ShoppingCart, PackageCheck, PackageX, Truck, Search, Bell, LayoutDashboard } from "lucide-react";

/**
 * A static, real-HTML representation of the WaselOps orders screen.
 * Every value shown is labelled sample data; it is the actual interface markup, not an image.
 */
export function AppPreview() {
  const rows = [
    { ref: "WS-2026-00184", name: "Fatima Zahra", city: "Casablanca", total: "349,00 DH", status: "À confirmer", tone: "amber" },
    { ref: "WS-2026-00183", name: "Youssef Alami", city: "Rabat", total: "623,00 DH", status: "En transit", tone: "indigo" },
    { ref: "WS-2026-00182", name: "Salma Bennani", city: "Marrakech", total: "199,00 DH", status: "Livrée", tone: "green" },
    { ref: "WS-2026-00181", name: "Karim Idrissi", city: "Tanger", total: "448,00 DH", status: "Retournée", tone: "red" },
  ];

  const toneClass: Record<string, string> = {
    amber: "bg-warning-50 text-warning-700 border-warning-100",
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-100",
    green: "bg-success-50 text-success-700 border-success-100",
    red: "bg-danger-50 text-danger-700 border-danger-100",
  };

  return (
    <div className="overflow-hidden rounded-[14px] border border-white/10 bg-navy-900 shadow-[0_40px_80px_-30px_rgba(7,15,30,0.8)] ring-1 ring-black/20">
      {/* Window chrome */}
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="ms-3 rounded-md bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/40">
          app.waselops.ma/dashboard/orders
        </span>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <div className="hidden w-[150px] shrink-0 border-e border-white/10 p-2.5 sm:block">
          <div className="mb-3 flex items-center gap-1.5 px-1.5">
            <span className="grid size-5 place-items-center rounded-md bg-brand-600 text-[9px] font-bold text-white">W</span>
            <span className="text-[11px] font-semibold text-white/85">WaselOps</span>
          </div>
          {[
            { icon: LayoutDashboard, label: "Tableau de bord" },
            { icon: ShoppingCart, label: "Commandes", active: true },
            { icon: Truck, label: "Livraisons" },
          ].map((i) => (
            <div
              key={i.label}
              className={`mb-0.5 flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-[10px] ${
                i.active ? "bg-brand-600/20 text-brand-300" : "text-white/45"
              }`}
            >
              <i.icon className="size-3" />
              {i.label}
            </div>
          ))}
        </div>

        {/* Main */}
        <div className="min-w-0 flex-1 bg-[#0d1a2d] p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <div>
              <p className="text-[11.5px] font-semibold text-white/90">Commandes</p>
              <p className="text-[9px] text-white/35">30 derniers jours · 412 commandes</p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="flex items-center gap-1 rounded-md border border-white/10 px-1.5 py-1 text-[9px] text-white/40">
                <Search className="size-2.5" /> Rechercher
              </span>
              <Bell className="size-3 text-white/40" />
            </div>
          </div>

          <div className="mb-2.5 grid grid-cols-3 gap-1.5">
            {[
              { label: "À confirmer", value: "23", tone: "text-warning-400" },
              { label: "En transit", value: "87", tone: "text-cyan-400" },
              { label: "Livrées", value: "241", tone: "text-success-400" },
            ].map((k) => (
              <div key={k.label} className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5">
                <p className="text-[8.5px] text-white/40">{k.label}</p>
                <p className={`text-[13px] font-semibold ${k.tone}`}>{k.value}</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-md border border-white/10">
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 border-b border-white/10 bg-white/[0.03] px-2 py-1.5 text-[8px] font-semibold uppercase tracking-wider text-white/35">
              <span>Référence</span>
              <span>Client</span>
              <span>Statut</span>
            </div>
            {rows.map((r) => (
              <div key={r.ref} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 border-b border-white/[0.06] px-2 py-1.5 last:border-0">
                <span className="truncate font-mono text-[9px] text-white/70">{r.ref}</span>
                <span className="truncate text-[9px] text-white/55">
                  {r.name} · {r.city}
                </span>
                <span className={`rounded-full border px-1.5 py-0.5 text-[8px] font-medium ${toneClass[r.tone]}`}>{r.status}</span>
              </div>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-between rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5">
            <span className="text-[8.5px] text-white/40">Bénéfice net estimé</span>
            <span className="text-[10px] font-semibold text-success-400">18 240,00 DH</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-white/10 px-4 py-1.5 text-[8.5px] text-white/30">
        <span className="flex items-center gap-1">
          <PackageCheck className="size-2.5" /> Données d&apos;exemple
        </span>
        <span className="flex items-center gap-1">
          <PackageX className="size-2.5" /> Interface réelle de l&apos;application
        </span>
      </div>
    </div>
  );
}
