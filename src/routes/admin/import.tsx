import { createFileRoute } from "@tanstack/react-router";
import { ImportPage } from "../../admin/import-page";

export const Route = createFileRoute("/admin/import")({
  component: ImportPage,
});
