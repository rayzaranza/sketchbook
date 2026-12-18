const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function compareSketches(
  a: DOMStringMap,
  b: DOMStringMap,
  order: string,
) {
  if (order === "created" || order === "edited") {
    const difference = Number(b[order] || 0) - Number(a[order] || 0);
    if (difference) return difference;
  }
  return (
    names.compare(a.name ?? "", b.name ?? "") ||
    names.compare(a.slug ?? "", b.slug ?? "")
  );
}
