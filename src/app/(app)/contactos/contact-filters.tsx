"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ContactFilters({ q, tag, origin, tags }: { q: string; tag: string; origin: string; tags: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(q);

  const go = (next: { q?: string; etiqueta?: string; origen?: string }) => {
    const params = new URLSearchParams();
    const merged = { q: text, etiqueta: tag, origen: origin, ...next };
    for (const [k, v] of Object.entries(merged)) if (v && v !== "todas" && v !== "todos") params.set(k, v);
    router.replace(`${pathname}?${params}`);
  };

  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => go({ q: text }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="relative flex-1">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Buscar por nombre, teléfono, correo o matrícula"
          className="pl-8"
          aria-label="Buscar contactos"
        />
      </div>
      <Select value={tag || "todas"} onValueChange={(v) => go({ etiqueta: v })}>
        <SelectTrigger className="sm:w-44" aria-label="Etiqueta">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="todas">Todas las etiquetas</SelectItem>
          {tags.map((t) => (
            <SelectItem key={t} value={t}>
              {t}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={origin || "todos"} onValueChange={(v) => go({ origen: v })}>
        <SelectTrigger className="sm:w-44" aria-label="Origen">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="todos">Cualquier origen</SelectItem>
          <SelectItem value="WHATSAPP">Llegó por WhatsApp</SelectItem>
          <SelectItem value="MANUAL">Alta manual</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
