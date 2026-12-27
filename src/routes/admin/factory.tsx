import { createFileRoute } from "@tanstack/react-router";
import { FactoryPage } from "../../admin/factory-page";
export const Route = createFileRoute("/admin/factory")({
  component: FactoryPage,
});
