import type { ExpenseCategoryName } from "@/lib/nlp/types";

export type MerchantDefinition = {
  aliases: string[];
  category: ExpenseCategoryName | null;
  name: string;
  removableFromDescription: boolean;
};

export const MERCHANT_LEXICON: MerchantDefinition[] = [
  {
    name: "Kopi Kenangan",
    aliases: ["kopi kenangan", "kopken"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Janji Jiwa",
    aliases: ["janji jiwa"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "GoFood",
    aliases: ["gofood", "gopud", "gofud", "shopeefood"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "GrabFood",
    aliases: ["grabfood", "grabfud"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Indomaret",
    aliases: ["indomaret", "indomart", "indmaret", "indomret"],
    category: "Shopping",
    removableFromDescription: true,
  },
  {
    name: "Alfamart",
    aliases: ["alfamart", "alfamaret", "alfamrt", "alfa"],
    category: "Shopping",
    removableFromDescription: true,
  },
  {
    name: "Shopee",
    aliases: ["shopee"],
    category: "Shopping",
    removableFromDescription: true,
  },
  {
    name: "Tokopedia",
    aliases: ["tokopedia"],
    category: "Shopping",
    removableFromDescription: true,
  },
  {
    name: "Lazada",
    aliases: ["lazada"],
    category: "Shopping",
    removableFromDescription: true,
  },
  {
    name: "Gojek",
    aliases: ["gojek", "gojex", "gojekk"],
    category: "Transport",
    removableFromDescription: false,
  },
  {
    name: "Grab",
    aliases: ["grab"],
    category: "Transport",
    removableFromDescription: false,
  },
  {
    name: "Maxim",
    aliases: ["maxim"],
    category: "Transport",
    removableFromDescription: false,
  },
  {
    name: "McDonald's",
    aliases: ["mcd", "mcdonalds", "mcdonald", "mc donald", "mcdonald's"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "KFC",
    aliases: ["kfc"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Burger King",
    aliases: ["burger king", "bk"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "HokBen",
    aliases: ["hokben", "hoka hoka bento"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Solaria",
    aliases: ["solaria"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Warteg",
    aliases: ["warteg"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Warung Padang",
    aliases: ["warung padang", "padang"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Mixue",
    aliases: ["mixue"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Starbucks",
    aliases: ["starbucks"],
    category: "Food & Beverage",
    removableFromDescription: false,
  },
  {
    name: "Netflix",
    aliases: ["netflix", "netflx"],
    category: "Subscription",
    removableFromDescription: false,
  },
  {
    name: "Spotify",
    aliases: ["spotify", "spotipy"],
    category: "Subscription",
    removableFromDescription: false,
  },
  {
    name: "YouTube",
    aliases: ["youtube", "yt premium"],
    category: "Subscription",
    removableFromDescription: false,
  },
  {
    name: "iCloud",
    aliases: ["icloud"],
    category: "Subscription",
    removableFromDescription: false,
  },
  {
    name: "PLN",
    aliases: ["pln"],
    category: "Bills",
    removableFromDescription: false,
  },
  {
    name: "DANA",
    aliases: ["dana"],
    category: "Transfer",
    removableFromDescription: false,
  },
  {
    name: "GoPay",
    aliases: ["gopay"],
    category: "Transfer",
    removableFromDescription: false,
  },
  {
    name: "OVO",
    aliases: ["ovo"],
    category: "Transfer",
    removableFromDescription: false,
  },
  {
    name: "ShopeePay",
    aliases: ["shopeepay"],
    category: "Transfer",
    removableFromDescription: false,
  },
  {
    name: "BCA",
    aliases: ["bca"],
    category: "Transfer",
    removableFromDescription: false,
  },
  {
    name: "Mandiri",
    aliases: ["mandiri"],
    category: "Transfer",
    removableFromDescription: false,
  },
  {
    name: "BRI",
    aliases: ["bri"],
    category: "Transfer",
    removableFromDescription: false,
  },
  {
    name: "BNI",
    aliases: ["bni"],
    category: "Transfer",
    removableFromDescription: false,
  },
];
