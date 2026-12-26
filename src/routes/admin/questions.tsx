import { createFileRoute } from "@tanstack/react-router";
import { QuestionsPage } from "../../admin/questions";

export const Route = createFileRoute("/admin/questions")({
  component: QuestionsPage,
});
