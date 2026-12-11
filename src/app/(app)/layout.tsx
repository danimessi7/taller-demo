import { cookies } from "next/headers";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/db";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app/app-sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [business, cookieStore, attention] = await Promise.all([
    prisma.business.findUnique({ where: { id: 1 } }),
    cookies(),
    prisma.conversation.count({ where: { status: "ABIERTA", OR: [{ needsAttention: true }, { unreadCount: { gt: 0 } }] } }),
  ]);
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppSidebar
          user={user}
          business={{ name: business?.name ?? "[taller demo]", hasLogo: Boolean(business?.logoPath) }}
          badges={{ "/bandeja": attention }}
        />
        <SidebarInset className="min-w-0">{children}</SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
