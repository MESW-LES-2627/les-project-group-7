import priceBandsJson from "../../../prisma/data/price-bands.json";

const BAND_IDS = ["FREE", "€", "€€", "€€€"] as const;

export type PriceBandId = (typeof BAND_IDS)[number];

export interface PriceBand {
  id: PriceBandId;
  icon: string;
  minAmount: number;
  maxAmount: number | null;
}

interface PriceBandsFile {
  currency: string;
  bands: readonly {
    id: string;
    icon: string;
    minAmount: number;
    maxAmount: number | null;
  }[];
}

const file = priceBandsJson as PriceBandsFile;

function loadBands(): Record<PriceBandId, PriceBand> {
  const byId = new Map(file.bands.map((band) => [band.id, band]));
  const loaded = {} as Record<PriceBandId, PriceBand>;

  for (const id of BAND_IDS) {
    const band = byId.get(id);
    if (
      !band ||
      typeof band.minAmount !== "number" ||
      (band.maxAmount !== null && typeof band.maxAmount !== "number")
    ) {
      throw new Error(`price-bands.json is missing a valid band for ${id}`);
    }
    loaded[id] = {
      id,
      icon: band.icon,
      minAmount: band.minAmount,
      maxAmount: band.maxAmount,
    };
  }

  return loaded;
}

export const PRICE_BANDS = loadBands();

export function priceBandOf(
  level: string | null | undefined
): PriceBand | null {
  if (typeof level !== "string" || !Object.hasOwn(PRICE_BANDS, level)) {
    return null;
  }
  return PRICE_BANDS[level as PriceBandId];
}

/** Formats a euro amount with the currency icon, e.g. 15 → "€15". */
export function formatEuroAmount(amount: number): string {
  return `€${amount}`;
}

/**
 * Common display for a price: icon and amount together.
 * A single `amount` wins over a range. Missing parts are left out.
 * Examples: "€€ · €16–40", "€ · €12", "€25".
 */
export function formatPrice(options: {
  icon?: string | null;
  amount?: number | null;
  minAmount?: number | null;
  maxAmount?: number | null;
}): string {
  const icon = options.icon?.trim() ?? "";
  const amountText = amountLabel(options);

  if (icon && amountText) {
    return `${icon} · ${amountText}`;
  }
  return icon || amountText;
}

function amountLabel(options: {
  amount?: number | null;
  minAmount?: number | null;
  maxAmount?: number | null;
}): string {
  if (options.amount != null && Number.isFinite(options.amount)) {
    return formatEuroAmount(options.amount);
  }
  if (options.minAmount == null || !Number.isFinite(options.minAmount)) {
    return "";
  }
  if (options.maxAmount == null) {
    return `${formatEuroAmount(options.minAmount)}+`;
  }
  if (options.minAmount === options.maxAmount) {
    return formatEuroAmount(options.minAmount);
  }
  return `${formatEuroAmount(options.minAmount)}–${options.maxAmount}`;
}

/** Icon and typical amount range for a stored price / budget level. */
export function formatPriceDisplay(level: string | null | undefined): string {
  const band = priceBandOf(level);
  if (!band) {
    return "Price unknown";
  }
  if (band.id === "FREE") {
    return "Free";
  }
  return formatPrice({
    icon: band.icon,
    minAmount: band.minAmount,
    maxAmount: band.maxAmount,
  });
}
