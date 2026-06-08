export type SlangReplacement = {
  from: RegExp;
  to: string;
};

export const SLANG_REPLACEMENTS: SlangReplacement[] = [
  { from: /\btdi\b/g, to: "tadi" },
  { from: /\bkmrn\b/g, to: "kemarin" },
  { from: /\bkemaren\b/g, to: "kemarin" },
  { from: /\bmalem\b/g, to: "malam" },
  { from: /\btrus\b/g, to: "terus" },
  { from: /\btrs\b/g, to: "terus" },
  { from: /\babis itu\b/g, to: "abis itu" },
  { from: /\bhabis itu\b/g, to: "abis itu" },
  { from: /\bsm\b/g, to: "sama" },
  { from: /\bama\b/g, to: "sama" },
  { from: /\brebu\b/g, to: "ribu" },
  { from: /\btf\b/g, to: "transfer" },
  { from: /\btrf\b/g, to: "transfer" },
  { from: /\bbyr\b/g, to: "bayar" },
  { from: /\bbl\b/g, to: "beli" },
  { from: /\bbli\b/g, to: "beli" },
  { from: /\bmkn\b/g, to: "makan" },
  { from: /\bmam(?:am)?\b/g, to: "makan" },
  { from: /\bpaketdata\b/g, to: "paket data" },
  { from: /\bpaketan\b/g, to: "paket data" },
  { from: /\btop\s+up\b/g, to: "topup" },
  { from: /\bnasgor\b/g, to: "nasi goreng" },
  { from: /\besteh\b/g, to: "es teh" },
  { from: /\bes teh indonesia\b/g, to: "es teh" },
  { from: /\bkopken\b/g, to: "kopi kenangan" },
];
