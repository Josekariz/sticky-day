/** Tour ↔ Navbar: open the mobile hamburger so Calendar / Your day can be spotlighted. */

export const TOUR_NAV_EVENT = "sticky-day:tour-nav";

export function setTourNavOpen(open: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TOUR_NAV_EVENT, { detail: { open } }));
}
