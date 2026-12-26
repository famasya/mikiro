import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, Output } from "ai";
import { z } from "zod";
export const DEFAULT_MODEL = "openai/gpt-4o-mini";
const Localized = z.object({
  prompt: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  why: z.string(),
});
export async function translate(
  apiKey: string,
  model: string,
  question: { prompt: string; options: string[]; why: string },
) {
  const { output } = await generateText({
    model: createOpenRouter({ apiKey })(model),
    output: Output.object({ schema: Localized }),
    system:
      "Terjemahkan soal trivia dari bahasa Inggris ke bahasa Indonesia yang alami dan mudah dipahami. Terjemahkan pertanyaan, setiap pilihan jawaban, dan penjelasan. Setiap pilihan harus diterjemahkan ke bahasa Indonesia, termasuk kata biasa seperti Water menjadi Air, True menjadi Benar, dan nama negara atau kota memakai padanan Indonesia yang lazim seperti Prancis, Belanda, atau Lituania. Hanya nama orang, merek, dan judul karya yang tetap dalam bahasa aslinya. Pertahankan urutan pilihan persis sama dan jumlahnya tetap empat. Jangan mengubah fakta, angka, atau satuan. Balas hanya dengan objek JSON sesuai skema.",
    prompt: JSON.stringify(question),
  });
  return output;
}
