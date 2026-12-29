import type { SVGProps } from "react";

/**
 * Biblos Zoes — Living Systems Emblem
 * Combines a cellular cluster base with an evolutionary branching canopy.
 */
export function BiblosEmblem({ className = "h-7 w-7", ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <g stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        {/* Organic cell colony base */}
        <path d="M27 52c6.5 2.8 15 0.6 19.6-6.2 4.2-6.2 4-14.2-0.5-18.8-3.6-3.7-9.4-3.7-13.8 0.2-4.4 4-7.4 11-8.5 18.8-0.3 2.5 0.9 5 3.2 6Z" />
        <circle cx="39.5" cy="35" r="4.8" />
        <circle cx="33.8" cy="45.2" r="3.8" />
        <circle cx="44.8" cy="44" r="3.1" />
        {/* Branching phylogenetic stems */}
        <path d="M24 47C24 37 26.5 28.5 31 22" />
        <path d="M25.5 35.5C19.5 32.5 15 27.5 12.5 21" />
        <path d="M18.5 29.2C15 30.4 11 29.8 8 27.5" />
        <path d="M28 27C25.2 20.5 24.8 14.8 26.5 9.8" />
        <path d="M31 22C36 16.8 41.8 14 48 13.5" />
        <path d="M38 16.5C39.8 12.2 42.6 8.8 46.5 7.2" />
      </g>
      {/* Terracotta & Eucalyptus clade tips */}
      <circle cx="12.5" cy="21" r="3.2" fill="#CB5A42" />
      <circle cx="8" cy="27.5" r="2.6" fill="#A5B8A2" />
      <circle cx="26.5" cy="9.8" r="3.2" fill="#CB5A42" />
      <circle cx="48" cy="13.5" r="2.9" fill="#A5B8A2" />
      <circle cx="46.5" cy="7.2" r="2.7" fill="#CB5A42" />
    </svg>
  );
}
