import { useEffect } from "react";
import {
  createRootRoute,
  HeadContent,
  Scripts,
  Outlet,
} from "@tanstack/react-router";
import "@fontsource/fredoka-one/latin-400.css";
import "@fontsource-variable/nunito/index.css";
import "../style.css";
import "../glow.css";
export const Route = createRootRoute({
  component: function Root() {
    useEffect(() => {
      if (import.meta.env.PROD && "serviceWorker" in navigator)
        void navigator.serviceWorker.register("/sw.js");
    }, []);
    return (
      <html lang="id">
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>mikiro — Duel Trivia</title>
          <link rel="icon" href="/mikiro-logo.png" />
          <link rel="manifest" href="/manifest.webmanifest" />
          <meta name="theme-color" content="#4db8ff" />
          <meta property="og:title" content="Mikiro — Siap jadi juara kuis?" />
          <meta property="og:image" content="/mikiro-logo.png" />
          <meta
            property="og:description"
            content="Tantang temanmu dalam duel 10 soal. Kamu punya 8 detik per soal."
          />
          <HeadContent />
        </head>
        <body>
          <Outlet />
          <Scripts />
        </body>
      </html>
    );
  },
});
