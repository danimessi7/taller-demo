import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { fmt } from "@/lib/dates";
import { ROLE_LABEL } from "@/lib/labels";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserDialog, UserActiveToggle } from "./user-dialogs";

export const metadata: Metadata = { title: "Usuarios" };

export default async function UsuariosPage() {
  const me = await requireAdmin();
  const users = await prisma.user.findMany({
    orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
  });

  return (
    <>
      <PageHeader title="Usuarios" description="Administradores y empleados del taller" actions={<UserDialog mode="create" />} />
      <PageBody>
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead className="hidden md:table-cell">Correo</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead className="hidden sm:table-cell">Alta</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id} className={u.active ? "" : "text-muted-foreground"}>
                  <TableCell className="font-medium">
                    {u.name}
                    {u.id === me.id && <span className="ml-1 text-xs text-muted-foreground">(tú)</span>}
                    <div className="text-xs font-normal text-muted-foreground md:hidden">{u.email}</div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{u.email}</TableCell>
                  <TableCell>
                    <Badge variant={u.role === "ADMIN" ? "default" : "secondary"}>{ROLE_LABEL[u.role]}</Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{fmt(u.createdAt, "d MMM yyyy")}</TableCell>
                  <TableCell>
                    <UserActiveToggle id={u.id} active={u.active} disabled={u.id === me.id} />
                  </TableCell>
                  <TableCell>
                    <UserDialog mode="edit" user={{ id: u.id, name: u.name, email: u.email, role: u.role }} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </PageBody>
    </>
  );
}
