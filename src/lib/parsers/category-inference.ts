export type CategoryInference = {
  slug: string;
  confidence: number;
  matchedKeyword: string | null;
};

const categoryRules: Array<{ slug: string; keywords: string[] }> = [
  {
    slug: "food-beverage",
    keywords: [
      "makan",
      "ayam",
      "nasi",
      "kopi",
      "bakso",
      "cabe",
      "es teh",
      "minum",
      "resto",
      "warung",
    ],
  },
  {
    slug: "transport",
    keywords: [
      "gojek",
      "grab",
      "bensin",
      "parkir",
      "tol",
      "kereta",
      "bus",
      "ojol",
    ],
  },
  {
    slug: "shopping",
    keywords: ["baju", "skincare", "sepatu", "shopee", "tokopedia", "belanja"],
  },
  {
    slug: "bills",
    keywords: [
      "listrik",
      "air",
      "internet",
      "pulsa",
      "paket data",
      "pln",
      "tagihan",
      "wifi",
    ],
  },
  {
    slug: "subscription",
    keywords: ["netflix", "spotify", "youtube", "icloud"],
  },
  {
    slug: "health",
    keywords: ["obat", "dokter", "apotek", "vitamin"],
  },
  {
    slug: "education",
    keywords: ["buku", "course", "kelas", "kuliah"],
  },
  {
    slug: "entertainment",
    keywords: ["bioskop", "game", "konser", "tiket"],
  },
  {
    slug: "transfer",
    keywords: ["transfer", "kirim uang", "tf"],
  },
];

function normalizeText(value: string) {
  return ` ${value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

export function inferCategory(value: string): CategoryInference {
  const normalized = normalizeText(value);

  for (const rule of categoryRules) {
    const keyword = rule.keywords.find((candidate) =>
      normalized.includes(` ${candidate} `),
    );

    if (keyword) {
      return {
        slug: rule.slug,
        confidence: 0.9,
        matchedKeyword: keyword,
      };
    }
  }

  return {
    slug: "other",
    confidence: 0.65,
    matchedKeyword: null,
  };
}
