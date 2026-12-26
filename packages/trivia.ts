import type { Question } from "./core.ts";
const packs = [
  [
    "globe_showing_asia-australia",
    "Apa ibu kota {x}?",
    "Jepang:Tokyo|Thailand:Bangkok|Australia:Canberra|Italia:Roma|Spanyol:Madrid|Prancis:Paris|Portugal:Lisboa|Filipina:Manila|Mesir:Kairo|Kanada:Ottawa|Turki:Ankara|Vietnam:Hanoi|Brasil:Brasilia|Kenya:Nairobi|Norwegia:Oslo|Swedia:Stockholm|Jerman:Berlin|India:New Delhi|Korea Selatan:Seoul|Finlandia:Helsinki",
  ],
  [
    "national_park",
    "Di provinsi mana kota {x} berada?",
    "Surabaya:Jawa Timur|Semarang:Jawa Tengah|Bandung:Jawa Barat|Denpasar:Bali|Padang:Sumatra Barat|Medan:Sumatra Utara|Makassar:Sulawesi Selatan|Ambon:Maluku|Pontianak:Kalimantan Barat|Pekanbaru:Riau|Palembang:Sumatra Selatan|Manado:Sulawesi Utara|Mataram:Nusa Tenggara Barat|Kupang:Nusa Tenggara Timur|Samarinda:Kalimantan Timur|Serang:Banten",
  ],
  [
    "test_tube",
    "Apa lambang kimia untuk {x}?",
    "emas:Au|perak:Ag|tembaga:Cu|besi:Fe|oksigen:O|nitrogen:N|helium:He|hidrogen:H|karbon:C|kalsium:Ca|kalium:K|natrium:Na|seng:Zn|timah:Sn|raksa:Hg|aluminium:Al|magnesium:Mg|neon:Ne|silikon:Si|litium:Li",
  ],
  [
    "books",
    "Apa arti kata bahasa Inggris “{x}”?",
    "butterfly:kupu-kupu|library:perpustakaan|mountain:gunung|island:pulau|river:sungai|ocean:samudra|rain:hujan|thunder:guntur|cloud:awan|bridge:jembatan|chair:kursi|pencil:pensil|book:buku|door:pintu|road:jalan|mirror:cermin|window:jendela|bicycle:sepeda|garden:kebun|water:air",
  ],
  [
    "musical_notes",
    "Dari daerah mana lagu “{x}” berasal?",
    "Gundul-Gundul Pacul:Jawa Tengah|Manuk Dadali:Jawa Barat|Ampar-Ampar Pisang:Kalimantan Selatan|Bungong Jeumpa:Aceh|Anging Mammiri:Sulawesi Selatan|Soleram:Riau|Kicir-Kicir:Betawi|Janger:Bali",
  ],
  [
    "ringed_planet",
    "Planet ke-{x} dari Matahari adalah …",
    "1:Merkurius|2:Venus|3:Bumi|4:Mars|5:Jupiter|6:Saturnus|7:Uranus|8:Neptunus",
  ],
  [
    "light_bulb",
    "Siapa penulis novel “{x}”?",
    "Laskar Pelangi:Andrea Hirata|Bumi Manusia:Pramoedya Ananta Toer|Negeri 5 Menara:Ahmad Fuadi|Perahu Kertas:Dee Lestari|Dilan 1990:Pidi Baiq|Pulang (seri Bujang):Tere Liye|Siti Nurbaya:Marah Rusli|Sang Pemimpi:Andrea Hirata",
  ],
];
export function trivia(k: number, n: number, key: number): Question {
  const [icon, template, raw] = packs[k];
  const pairs = raw.split("|").map((x) => x.split(":"));
  const [topic, correct] = pairs[n % pairs.length];
  const others = [...new Set(pairs.map((p) => p[1]))].filter(
    (x) => x !== correct,
  );
  const options = [0, 1, 2].map((i) => others[(n + i) % others.length]);
  options.splice(key, 0, correct);
  return {
    id: "t1-" + k + "-" + (n % pairs.length),
    icon,
    prompt: template.replace("{x}", topic),
    options,
    key,
    why: [
      correct + " adalah ibu kota " + topic + ".",
      topic + " berada di " + correct + ".",
      topic + " dilambangkan dengan " + correct + ".",
      topic + " berarti " + correct + ".",
      topic + " berasal dari " + correct + ".",
      correct + " menempati urutan ke-" + topic + " dari Matahari.",
      topic + " ditulis oleh " + correct + ".",
    ][k],
    difficulty: [-1, -1, 0, 0, 1, -1, 0][k],
  };
}
