import { useState } from "react";
export function Account({
  anonymous,
  callback = "/",
}: {
  anonymous: boolean;
  callback?: string;
}) {
  const [error, E] = useState(""),
    [busy, B] = useState(false);
  async function google() {
    B(true);
    E("");
    try {
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          callbackURL: callback,
          errorCallbackURL: "/?authError=google",
          disableRedirect: true,
        }),
      });
      const result = await response.json();
      if (
        !response.ok ||
        !result ||
        typeof result !== "object" ||
        !("url" in result) ||
        typeof result.url !== "string"
      )
        throw Error();
      window.location.assign(result.url);
    } catch {
      E("Google belum tersedia. Coba lagi nanti.");
      B(false);
    }
  }
  async function signOut() {
    B(true);
    try {
      const r = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw Error();
      location.reload();
    } catch {
      E("Gagal keluar. Coba lagi.");
      B(false);
    }
  }
  return (
    <div className="account">
      {anonymous ? (
        <>
          <p>Masuk untuk menyimpan riwayat permainan.</p>
          <button
            className="mk-google-button"
            disabled={busy}
            onClick={google}
            type="button"
          >
            <svg
              aria-hidden="true"
              className="mk-google-icon"
              viewBox="0 0 100 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <g clipPath="url(#mk-google-clip)">
                <path
                  fill="#4285f4"
                  d="M100 51.114c0-4.113-.341-7.113-1.073-10.227H51.018v18.56h28.118C78.573 64.054 75.513 71 68.71 75.668l-.096.618 15.146 11.5 1.046.1C94.45 79.169 100 66.332 100 51.114"
                />
                <path
                  fill="#34a853"
                  d="M51.023 100c13.773 0 25.336-4.446 33.786-12.115l-16.1-12.218c-4.309 2.946-10.09 5-17.686 5a30.66 30.66 0 0 1-29.028-20.781l-.6.05L5.645 71.88l-.204.564c8.39 16.331 25.627 27.554 45.582 27.554"
                />
                <path
                  fill="#fbbc05"
                  d="M22 59.886a30.2 30.2 0 0 1-1.714-9.887c0-3.445.628-6.777 1.641-9.886l-.027-.668L5.955 27.308l-.523.246A49.2 49.2 0 0 0 0 49.999c0 8.055 1.982 15.668 5.44 22.446z"
                />
                <path
                  fill="#eb4335"
                  d="M51.023 19.332c9.582 0 16.04 4.054 19.727 7.445L85.145 13c-8.84-8.055-20.35-13-34.122-13C31.063 0 13.832 11.223 5.44 27.554l16.5 12.56a30.77 30.77 0 0 1 29.082-20.782"
                />
              </g>
              <defs>
                <clipPath id="mk-google-clip">
                  <path fill="#fff" d="M0 0h100v100H0z" />
                </clipPath>
              </defs>
            </svg>
            Lanjutkan dengan Google
          </button>
        </>
      ) : (
        <button className="mk-btn-danger" disabled={busy} onClick={signOut}>
          Keluar akun
        </button>
      )}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}
