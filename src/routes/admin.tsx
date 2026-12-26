import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "../admin/layout";

export const Route = createFileRoute("/admin")({ component: AdminLayout });
