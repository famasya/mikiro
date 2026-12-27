import { z } from "zod";

export const languages = {
  id: "Indonesia",
  en: "English",
  ar: "العربية",
  ja: "日本語",
  zh: "中文",
  ko: "한국어",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  pt: "Português",
  ms: "Melayu",
  hi: "हिन्दी",
} as const;
export type Language = keyof typeof languages;
export const variantSchema = z.object({
  lang: z.enum(Object.keys(languages) as [Language, ...Language[]]),
  prompt: z.string().trim().min(5).max(1000),
  options: z.array(z.string().trim().min(1).max(400)).length(4),
  why: z.string().trim().min(1).max(1500),
});
export const questionSchema = z.object({
  correct: z.number().int().min(0).max(3),
  variants: z.array(variantSchema).min(1).max(12),
  reference: z.string().trim().min(1).max(1000),
});
export const validationSchema = z.object({
  factual: z.boolean(),
  unambiguous: z.boolean(),
  languages: z.boolean(),
  unique: z.boolean(),
  notes: z.string().min(1).max(2000),
});
export type FactoryQuestion = z.infer<typeof questionSchema>;
export type FactoryValidation = z.infer<typeof validationSchema>;
export const batchSchema = z
  .object({
    topic: z.string().trim().min(2).max(200),
    difficulty: z.number().int().min(-1).max(1),
    amount: z.number().int().min(1).max(200),
    languages: z.array(variantSchema.shape.lang).min(1).max(12),
    model: z
      .string()
      .regex(/^[\w.-]+\/[\w.:-]+$/)
      .max(100),
    validator: z
      .string()
      .regex(/^[\w.-]+\/[\w.:-]+$/)
      .max(100),
  })
  .refine(
    (x) => new Set(x.languages).size === x.languages.length,
    "Bahasa harus unik",
  );

export function canonical(question: FactoryQuestion) {
  return (
    question.variants.find((v) => v.lang === "id") ??
    question.variants.find((v) => v.lang === "en") ??
    question.variants[0]
  );
}
export function checkQuestion(
  question: FactoryQuestion,
  wanted: readonly Language[],
) {
  const actual = question.variants
    .map((v) => v.lang)
    .sort()
    .join(",");
  if (actual !== [...wanted].sort().join(","))
    throw Error("Daftar bahasa tidak sesuai batch.");
  for (const v of question.variants) {
    if (
      new Set(
        v.options.map((s) => s.normalize("NFKC").trim().toLocaleLowerCase()),
      ).size !== 4
    )
      throw Error("Pilihan jawaban duplikat: " + v.lang);
  }
  return question;
}
export function passed(v: FactoryValidation) {
  return v.factual && v.unambiguous && v.languages && v.unique;
}

export const reviewSchema = z.object({
  source: z
    .url()
    .regex(/^https?:\/\//i)
    .max(1000),
  evidence: z.string().trim().min(10).max(2000),
  rightsConfirmed: z.literal(true),
});
export type FactoryReview = z.infer<typeof reviewSchema>;
export const rejectionSchema = z.string().trim().min(3).max(1000);
