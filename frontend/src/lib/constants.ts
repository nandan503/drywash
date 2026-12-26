export const BRAND = {
  name: "DRY WASH",
  tagline: "Premium Laundry & Garment Care Services",
  owner: "Himanshu Yadav",
  email: "nandanhimanshu89@gmail.com",
  phone: "8447482005",
  whatsappUrl: "https://wa.me/918447482005",
  whatsappPrefilled:
    "https://wa.me/918447482005?text=Hello%20DRY%20WASH%20(Sector%20107%2C%20Noida)%2C%20I%20would%20like%20assistance%20with%20a%20laundry%20pickup.",
  address: "Shop No. 4, Lotus 300, Sector 107, Noida, Uttar Pradesh – 201304, India.",
  shortLocation: "Lotus 300, Sector 107, Noida",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Shop%20No.4%20Lotus%20300%20Sector%20107%20Noida%20201304",
  mapsEmbedUrl:
    "https://maps.google.com/maps?q=Shop%20No.4%20Lotus%20300%20Sector%20107%20Noida%20201304&t=&z=15&ie=UTF8&iwloc=&output=embed",
  hours: "Mon–Sun: 7:30 AM – 9:30 PM",
};

export const ORDER_STAGES = [
  "Booking Received",
  "Pickup Scheduled",
  "Clothes Received",
  "Cleaning in Progress",
  "Quality Check",
  "Ready for Delivery",
  "Delivered",
] as const;

export const SERVICE_IMAGE_BY_SLUG: Record<string, string> = {
  "wash-and-fold": "/images/service-wash-fold.jpg",
  "dry-cleaning": "/images/service-dry-clean.jpg",
  "steam-ironing": "/images/service-steam-iron.jpg",
  "premium-garment-care": "/images/hero-atelier.jpg",
  "shoe-cleaning": "/images/service-shoe-care.jpg",
  "blanket-cleaning": "/images/service-blanket-care.jpg",
  "curtain-cleaning": "/images/service-curtain-care.jpg",
  "express-laundry": "/images/about-atelier.jpg",
};

export function resolveServiceImage(slug?: string, fallbackUrl?: string): string {
  if (slug && SERVICE_IMAGE_BY_SLUG[slug]) return SERVICE_IMAGE_BY_SLUG[slug];
  if (fallbackUrl && fallbackUrl.endsWith(".jpg")) return fallbackUrl;
  return "/images/hero-atelier.jpg";
}
