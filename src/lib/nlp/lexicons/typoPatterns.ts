import type { SlangReplacement } from "@/lib/nlp/lexicons/slangLexicon";

export const TYPO_REPLACEMENTS: SlangReplacement[] = [
  { from: /\bgopud\b/g, to: "gofood" },
  { from: /\bgofud\b/g, to: "gofood" },
  { from: /\bgo\s+food\b/g, to: "gofood" },
  { from: /\bgrabfud\b/g, to: "grabfood" },
  { from: /\bgrab\s+food\b/g, to: "grabfood" },
  { from: /\bgojekk\b/g, to: "gojek" },
  { from: /\bgojex\b/g, to: "gojek" },
  { from: /\bindomart\b/g, to: "indomaret" },
  { from: /\bindmaret\b/g, to: "indomaret" },
  { from: /\bindo\s+maret\b/g, to: "indomaret" },
  { from: /\balfamaret\b/g, to: "alfamart" },
  { from: /\balfamrt\b/g, to: "alfamart" },
  { from: /\balfa\b/g, to: "alfamart" },
  { from: /\bprkir\b/g, to: "parkir" },
  { from: /\bbnsin\b/g, to: "bensin" },
];
