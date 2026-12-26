import { createFileRoute, useLocation } from "@tanstack/react-router";
import { MatchScreen, useOnline } from "../online";

export const Route = createFileRoute("/match/$id")({ component: MatchPage });

function MatchPage() {
  const { id } = Route.useParams();
  return <Match key={id} id={id} />;
}

function Match({ id }: { id: string }) {
  const online = useOnline(
    () => {},
    () => {},
    id,
  );
  const pathname = useLocation({ select: (location) => location.pathname });
  const matchPath = `/match/${id}`;
  const resultPath = `${matchPath}/result`;
  if (pathname !== matchPath && pathname !== resultPath) return null;
  return <MatchScreen online={online} result={pathname === resultPath} />;
}
