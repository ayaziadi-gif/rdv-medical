"use client";

import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Agenda" },
  { href: "/admin/nouveau", label: "Nouveau RDV" },
  { href: "/admin/patients", label: "Patients" },
  { href: "/admin/praticiens", label: "Praticiens" },
  { href: "/admin/sms", label: "SMS" },
  { href: "/admin/parametres", label: "Paramètres", adminOnly: true },
];

export function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  return (
    <nav className="admin-nav" aria-label="Navigation secrétariat">
      {LINKS.filter((l) => !l.adminOnly || isAdmin).map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <a key={l.href} href={l.href} aria-current={active ? "page" : undefined}>
            {l.label}
          </a>
        );
      })}
    </nav>
  );
}
