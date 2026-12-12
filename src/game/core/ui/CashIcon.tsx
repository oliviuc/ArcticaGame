import { CASH_COLORS } from "@/game/core/render/models/cashVisuals";

interface CashIconProps {
    readonly className?: string;
}

/**
 * The currency icon for every DOM surface (HUD, prices, popups, pile labels): a bundle of
 * green paper money with a cream band, matching the 3D cash bundles. Sized by CSS (`.cash-icon`).
 */
export function CashIcon({ className }: CashIconProps) {
    return (
        <svg
            className={className ? `cash-icon ${className}` : "cash-icon"}
            viewBox="0 0 32 22"
            aria-hidden
            focusable="false"
        >
            <rect x="4" y="1" width="27" height="16" rx="3" fill={CASH_COLORS.print} />
            <rect
                x="1"
                y="5"
                width="27"
                height="16"
                rx="3"
                fill={CASH_COLORS.paper}
                stroke={CASH_COLORS.ink}
                strokeWidth="1.4"
            />
            <rect x="4.5" y="8.5" width="20" height="9" rx="1.5" fill={CASH_COLORS.print} />
            <rect x="10.5" y="4.3" width="8" height="17.4" fill={CASH_COLORS.band} />
            <text
                x="14.5"
                y="16.6"
                textAnchor="middle"
                fontSize="10"
                fontWeight="900"
                fontFamily="system-ui, sans-serif"
                fill={CASH_COLORS.ink}
            >
                $
            </text>
        </svg>
    );
}
