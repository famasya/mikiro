import { createFileRoute } from "@tanstack/react-router";

// The parent match screen owns the socket across gameplay and result routes.
export const Route = createFileRoute("/match/$id/result")({});
