/** Lower-cases, trims and drops accents, so "cafe" finds "Café" and "gracia" finds "Gràcia". */
export const plain = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
