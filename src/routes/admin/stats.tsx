import { createFileRoute } from "@tanstack/react-router";
import { StatsPage } from "../../admin/stats";

export const Route = createFileRoute("/admin/stats")({ component: StatsPage });
