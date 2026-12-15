export const PDF_TYPE_OPTIONS = [
  { value: 'FREE', label: 'मोफत चाचणी', englishLabel: 'Free' },
  { value: 'FOREST_BHARTI', label: 'वनरक्षक भरती', englishLabel: 'Forest' },
  { value: 'POLICE_BHARTI', label: 'पोलीस भरती', englishLabel: 'Police' },
] as const;

export type PdfType = typeof PDF_TYPE_OPTIONS[number]['value'];

export function resolvePdfType(value: string | null): PdfType {
  return PDF_TYPE_OPTIONS.find(option => option.value === value)?.value ?? 'FREE';
}
