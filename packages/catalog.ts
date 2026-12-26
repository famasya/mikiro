import { trivia } from "./trivia.ts";
import { random, type Question } from "./core.ts";
const types = [
  "game_die",
  "books",
  "rocket",
  "triangular_ruler",
  "musical_notes",
  "test_tube",
  "water_wave",
  "ringed_planet",
  "national_park",
  "light_bulb",
];
export function synthetic(id: number, seed: number): Question {
  const k = id % 10,
    n = Math.floor(id / 10),
    a = 3 + (n % 20),
    b = 2 + Math.floor(n / 20),
    x = a * b;
  const [prompt, value, why] = (
    [
      [
        `Dua dadu khusus menunjukkan ${a} dan ${b}. Berapa jumlahnya?`,
        a + b,
        `${a} + ${b} = ${a + b}.`,
      ],
      [
        `Ada ${a} rak berisi masing-masing ${b} buku. Berapa total buku?`,
        x,
        `${a} × ${b} = ${x}.`,
      ],
      [
        `Roket melaju ${a} km per detik. Berapa km jarak tempuhnya dalam ${b} detik?`,
        x,
        `Jarak = kecepatan × waktu = ${x} km.`,
      ],
      [
        `Berapa keliling persegi panjang berukuran ${a} × ${b} cm?`,
        2 * (a + b),
        `Keliling = 2 × (${a} + ${b}) cm.`,
      ],
      [
        `Lagu berdurasi ${b} menit diputar ${a} kali. Berapa detik totalnya?`,
        60 * x,
        `${x} menit × 60 = ${60 * x} detik.`,
      ],
      [
        `Dari ${x + a} ml air, ${a} ml menguap. Berapa ml tersisa?`,
        x,
        `${x + a} − ${a} = ${x} ml.`,
      ],
      [
        `Kapal menempuh ${x} km dalam ${b} jam. Berapa km/jam kecepatan rata-ratanya?`,
        a,
        `${x} ÷ ${b} = ${a}.`,
      ],
      [
        `Di planet P satu hari berlangsung ${a} jam. Berapa jam dalam ${b} hari di sana?`,
        x,
        `${a} × ${b} = ${x} jam.`,
      ],
      [
        `Berapa meter selisih ketinggian bukit ${100 * a + b} m dan ${10 * b} m?`,
        100 * a - 9 * b,
        `Kurangi ${100 * a + b} dengan ${10 * b}.`,
      ],
      [
        `Lanjutkan pola: ${a}, ${a + b}, ${a + 2 * b}, …`,
        a + 3 * b,
        `Setiap langkah bertambah ${b}.`,
      ],
    ] as const
  )[k];
  const key = seed % 4,
    options = [value + 1, value - 1, value + 2, value + 3].map(String);
  options[key] = String(value);
  return {
    id: "s1-" + id,
    prompt,
    options,
    key,
    why,
    icon: types[k],
    difficulty: [-1, -1, 0, 0, 1, -1, 0, -1, 1, 0][k],
  };
}
export function draw(
  seed: number,
  exclude = new Set<string>(),
  recent = new Set<string>(),
  bank: Question[] = [],
) {
  const rand = random(seed);
  const deck = types
    .map((_, k) => {
      if (k < 7 && rand() > 0.1) {
        const offset = Math.floor(rand() * 1000);
        for (let j = 0; j < 24; j++) {
          const q = trivia(k, offset + j, Math.floor(rand() * 4));
          if (!exclude.has(q.id) && !recent.has(q.id)) return q;
        }
      }
      let id = k + 10 * Math.floor(rand() * 200);
      for (let n = 0; n < 200; n++, id = (id + 10) % 2000)
        if (!exclude.has("s1-" + id) && !recent.has("s1-" + id))
          return synthetic(id, Math.floor(rand() * 65536));
      throw Error("Katalog habis");
    })
    .map((q) => ({ q, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.q);
  const extras = bank
    .filter((q) => !exclude.has(q.id) && !recent.has(q.id))
    .map((q) => ({ q, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.q);
  let i = 0;
  return deck.map((q) =>
    i < extras.length && rand() < 0.3 ? extras[i++] : q,
  );
}
