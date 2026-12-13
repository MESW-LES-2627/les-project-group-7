import { formatPriceLevel } from "@/domain/reviews/rating";

/**
 * The price of a place ("€€", "Free", "Price unknown"), written the same way everywhere (#187): the normal
 * font with the euros close together, on one line. A monospace font left gaps between them ("€ €").
 */
export default function PriceText({
  level,
}: {
  level: string | null | undefined;
}) {
  return (
    <span className="whitespace-nowrap tracking-tight">
      {formatPriceLevel(level)}
    </span>
  );
}
